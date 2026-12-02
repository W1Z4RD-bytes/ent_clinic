import { Router } from 'express';
import mongoose from 'mongoose';
import Patient from '../models/Patient.js';
import Visit, { VISIT_REASONS } from '../models/Visit.js';
import Surgery from '../models/Surgery.js';
import Expense, { EXPENSE_KINDS, EXPENSE_CATEGORIES } from '../models/Expense.js';
import { requireStaff } from '../middleware/auth.js';
import { can, canChange, dayOf } from '../lib/permissions.js';
import { CURRENCIES, PAY_METHODS, isDay, round2, zeroTotals, overCovered } from '../lib/money.js';
import {
  accountMoney, present, populateAccount, readMedicalAid, checkAccountMoney, resolvePatient, isHttpError,
  staffName, PATIENT_FIELDS, pick,
} from '../lib/accounts.js';

// The daily register: patients seen, what they paid, medical aid claims,
// and money out (expenses, cash drawings and, for managers only, salaries).
const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const today = () => dayOf(new Date());
const bad = (res, error, status = 400) => res.status(status).json({ error });
const populateVisit = populateAccount;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const validId = (id) => mongoose.isValidObjectId(id);
// ---- Patients ----
router.get('/patients', requireStaff('register.view'), wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q.length < 2) return res.json([]);
  const re = new RegExp(escapeRe(q), 'i');
  res.json(await Patient.find({ $or: [{ name: re }, { fileNumber: re }, { phone: re }] }).sort({ name: 1 }).limit(10).lean());
}));

// Names already used, to suggest while typing.
router.get('/medical-aids', requireStaff('register.view'), wrap(async (req, res) => {
  const [a, b, c] = await Promise.all([
    Patient.distinct('medicalAidName'), Visit.distinct('medicalAid.name'), Surgery.distinct('medicalAid.name'),
  ]);
  res.json([...new Set([...a, ...b, ...c].filter(Boolean))].sort((x, y) => x.localeCompare(y)));
}));

router.patch('/patients/:id', requireStaff('visits.record'), wrap(async (req, res) => {
  if (!validId(req.params.id)) return bad(res, 'Patient not found', 404);
  const fields = pick(req.body, PATIENT_FIELDS);
  if (fields.name === '') return bad(res, "Enter the patient's name");
  const unset = {};
  if (fields.fileNumber === '') { delete fields.fileNumber; unset.fileNumber = 1; }
  try {
    const p = await Patient.findByIdAndUpdate(req.params.id, { $set: fields, ...(Object.keys(unset).length && { $unset: unset }) },
      { new: true, runValidators: true });
    if (!p) return bad(res, 'Patient not found', 404);
    res.json(p);
  } catch (err) {
    if (err?.code === 11000) return bad(res, 'Another patient already has that file number', 409);
    throw err;
  }
}));

// ---- The day's register ----
router.get('/register', requireStaff('register.view'), wrap(async (req, res) => {
  const day = req.query.day || today();
  if (!isDay(day)) return bad(res, 'Pick a valid date');
  const user = req.user;

  const [visits, laterPayments, aidReceipts, surgeryPayments, surgeryAid, expenses, visitWaivers, surgeryWaivers] = await Promise.all([
    populateVisit(Visit.find({ day })).sort({ createdAt: 1 }),
    populateVisit(Visit.find({ day: { $ne: day }, 'payments.day': day })),
    populateVisit(Visit.find({ 'medicalAid.receivedDay': day })),
    populateAccount(Surgery.find({ 'payments.day': day })),
    populateAccount(Surgery.find({ 'medicalAid.receivedDay': day })),
    can(user, 'expenses.view')
      ? Expense.find({ day, ...(!can(user, 'salaries.manage') && { kind: { $ne: 'salary' } }) })
        .populate('createdBy', 'name').sort({ createdAt: 1 })
      : [],
    Visit.find({ 'waivers.day': day }).lean(),
    Surgery.find({ 'waivers.day': day }).lean(),
  ]);

  // Waived on this day: lowers what patients owe, never counted as money in.
  const waived = zeroTotals();
  for (const d of [...visitWaivers, ...surgeryWaivers]) {
    for (const w of d.waivers) if (w.day === day) waived[d.currency] = round2(waived[d.currency] + w.amount);
  }

  // Money in on this day, by method and currency
  const moneyIn = Object.fromEntries([...PAY_METHODS, 'medical_aid'].map((m) => [m, zeroTotals()]));
  for (const v of [...visits, ...laterPayments, ...surgeryPayments]) {
    for (const p of v.payments) if (p.day === day) moneyIn[p.method][v.currency] = round2(moneyIn[p.method][v.currency] + p.amount);
  }
  for (const v of [...aidReceipts, ...surgeryAid]) {
    moneyIn.medical_aid[v.currency] = round2(moneyIn.medical_aid[v.currency] + (v.medicalAid.amountReceived || 0));
  }
  const totalIn = zeroTotals();
  for (const byCur of Object.values(moneyIn)) for (const c of CURRENCIES) totalIn[c] = round2(totalIn[c] + byCur[c]);

  const billed = zeroTotals();
  const patientOwes = zeroTotals();
  const aidOutstanding = zeroTotals();
  const presented = visits.map(present);
  for (const v of presented) {
    billed[v.currency] = round2(billed[v.currency] + v.fee);
    patientOwes[v.currency] = round2(patientOwes[v.currency] + v.money.patientOwes);
    aidOutstanding[v.currency] = round2(aidOutstanding[v.currency] + v.money.aidOutstanding);
  }

  const moneyOut = Object.fromEntries(EXPENSE_KINDS.map((k) => [k, zeroTotals()]));
  for (const e of expenses) moneyOut[e.kind][e.currency] = round2(moneyOut[e.kind][e.currency] + e.amount);
  if (!can(user, 'salaries.manage')) delete moneyOut.salary;

  const canMoney = can(user, 'expenses.view');
  res.json({
    day,
    today: today(),
    visits: presented,
    laterPayments: laterPayments.map((v) => {
      const pv = present(v);
      return { ...pv, payments: pv.payments.filter((p) => p.day === day) };
    }),
    surgeryPayments: surgeryPayments.map((v) => {
      const pv = present(v);
      return { ...pv, kind: 'surgery', payments: pv.payments.filter((p) => p.day === day) };
    }),
    aidReceipts: [...aidReceipts.map((v) => ({ ...present(v), kind: 'visit' })), ...surgeryAid.map((v) => ({ ...present(v), kind: 'surgery' }))],
    expenses: expenses.map((e) => ({ ...e.toObject(), createdBy: staffName(e.createdBy) })),
    totals: {
      seen: visits.length,
      newPatients: visits.filter((v) => v.isNewPatient).length,
      billed,
      moneyIn,
      totalIn,
      patientOwes,
      aidOutstanding,
      waived,
      ...(canMoney && { moneyOut }),
    },
  });
}));

// ---- Visits ----
router.post('/visits', requireStaff('visits.record'), wrap(async (req, res) => {
  const b = req.body || {};
  const day = b.day || today();
  if (!isDay(day)) return bad(res, 'Pick a valid date');
  if (day > today()) return bad(res, "You can't record a visit for a future date");
  if (b.reason && !VISIT_REASONS.includes(b.reason)) return bad(res, 'Pick a reason for the visit');

  const medicalAid = readMedicalAid(b.medicalAid, { claimAmount: 0, status: 'not_claimed', amountReceived: 0 });
  const fee = round2(b.fee);
  const problem = checkAccountMoney({ currency: b.currency, fee, medicalAid });
  if (problem) return bad(res, problem);

  const payment = b.payment && Number(b.payment.amount) > 0 ? b.payment : null;
  if (payment && !PAY_METHODS.includes(payment.method)) return bad(res, 'Pick how they paid');

  let patient;
  try { patient = await resolvePatient(b, medicalAid, req.user); } catch (err) {
    if (isHttpError(err)) return bad(res, err.message, err.status);
    throw err;
  }

  const isNewPatient = !(await Visit.exists({ patient: patient._id }));
  const visit = new Visit({
    day, patient: patient._id, isNewPatient, reason: b.reason || 'consultation', notes: b.notes,
    currency: b.currency, fee, medicalAid, createdBy: req.user._id,
  });
  if (payment) {
    const owes = accountMoney(visit).patientOwes;
    if (round2(payment.amount) > owes) return bad(res, `That's more than the patient owes (${owes} ${b.currency})`);
    visit.payments.push({ day, method: payment.method, amount: payment.amount, createdBy: req.user._id });
  }
  await visit.save();
  res.status(201).json(present(await populateVisit(Visit.findById(visit._id))));
}));

async function findVisit(req, res) {
  if (!validId(req.params.id)) { bad(res, 'Visit not found', 404); return null; }
  const v = await Visit.findById(req.params.id);
  if (!v) { bad(res, 'Visit not found', 404); return null; }
  return v;
}

// Correct a visit's details (manager, or whoever entered it on the same day).
router.patch('/visits/:id', requireStaff('visits.record'), wrap(async (req, res) => {
  const v = await findVisit(req, res);
  if (!v) return;
  if (!canChange(req.user, v, today())) return bad(res, 'Only a manager can change this now', 403);
  const b = req.body || {};
  if (b.reason !== undefined && !VISIT_REASONS.includes(b.reason)) return bad(res, 'Pick a reason for the visit');
  const next = {
    currency: b.currency ?? v.currency,
    fee: b.fee !== undefined ? round2(b.fee) : v.fee,
    medicalAid: readMedicalAid(b.medicalAid, v.toObject().medicalAid || {}),
  };
  if (next.currency !== v.currency && v.payments.length) return bad(res, "Remove the payments before changing the currency");
  if (next.medicalAid.status === 'paid') next.medicalAid.amountReceived = next.medicalAid.claimAmount;
  const problem = checkAccountMoney(next);
  if (problem) return bad(res, problem);
  Object.assign(v, pick(b, ['reason', 'notes']), { currency: next.currency, fee: next.fee });
  v.medicalAid = next.medicalAid;
  if (overCovered(accountMoney(v))) return bad(res, "The patient's payments and waivers already come to more than that");
  await v.save();
  res.json(present(await populateVisit(Visit.findById(v._id))));
}));

router.delete('/visits/:id', requireStaff('visits.record'), wrap(async (req, res) => {
  const v = await findVisit(req, res);
  if (!v) return;
  if (!canChange(req.user, v, today())) return bad(res, 'Only a manager can remove this now', 403);
  await Visit.deleteOne({ _id: v._id });
  res.json({ ok: true });
}));

// ---- Money out ----
const KIND_PERMISSION = { expense: 'expenses.record', drawing: 'drawings.record', salary: 'salaries.manage' };

router.post('/expenses', requireStaff('expenses.record'), wrap(async (req, res) => {
  const b = req.body || {};
  const kind = b.kind || 'expense';
  if (!EXPENSE_KINDS.includes(kind)) return bad(res, 'Pick what kind of payment this is');
  if (!can(req.user, KIND_PERMISSION[kind])) return bad(res, "Your account can't record this", 403);
  const day = b.day || today();
  if (!isDay(day) || day > today()) return bad(res, 'Pick a valid date');
  if (kind === 'expense' && !EXPENSE_CATEGORIES.includes(b.category)) return bad(res, 'Pick a category');
  if (kind !== 'expense' && !String(b.description || '').trim()) {
    return bad(res, kind === 'salary' ? 'Enter who the salary is for' : 'Enter who took the drawing');
  }
  if (!CURRENCIES.includes(b.currency)) return bad(res, 'Pick USD or ZiG');
  if (!PAY_METHODS.includes(b.method)) return bad(res, 'Pick how it was paid');
  if (!(round2(b.amount) > 0)) return bad(res, 'Enter the amount');
  const e = await Expense.create({
    day, kind, category: kind === 'expense' ? b.category : undefined, description: b.description,
    amount: b.amount, currency: b.currency, method: b.method, createdBy: req.user._id,
  });
  res.status(201).json(e);
}));

router.delete('/expenses/:id', requireStaff('expenses.record'), wrap(async (req, res) => {
  if (!validId(req.params.id)) return bad(res, 'Not found', 404);
  const e = await Expense.findById(req.params.id);
  // Non-managers get "not found" for salaries, so they can't tell one exists.
  if (!e || (e.kind === 'salary' && !can(req.user, 'salaries.manage'))) return bad(res, 'Not found', 404);
  if (!canChange(req.user, e, today())) return bad(res, 'Only a manager can remove this now', 403);
  await Expense.deleteOne({ _id: e._id });
  res.json({ ok: true });
}));

export default router;
