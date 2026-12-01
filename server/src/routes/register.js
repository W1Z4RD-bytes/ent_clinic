import { Router } from 'express';
import mongoose from 'mongoose';
import Patient from '../models/Patient.js';
import Visit, { VISIT_REASONS } from '../models/Visit.js';
import Expense, { EXPENSE_KINDS, EXPENSE_CATEGORIES } from '../models/Expense.js';
import { requireStaff } from '../middleware/auth.js';
import { can, canChange, dayOf } from '../lib/permissions.js';
import { CURRENCIES, PAY_METHODS, CLAIM_STATUSES, isDay, round2, zeroTotals } from '../lib/money.js';

// The daily register: patients seen, what they paid, medical aid claims,
// and money out (expenses, cash drawings and, for managers only, salaries).
const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const today = () => dayOf(new Date());
const bad = (res, error, status = 400) => res.status(status).json({ error });
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const validId = (id) => mongoose.isValidObjectId(id);
const sum = (list, f = (x) => x.amount) => round2(list.reduce((t, x) => t + (Number(f(x)) || 0), 0));

// ---- Money worked out for one visit ----
export function visitMoney(v) {
  const aid = v.medicalAid || {};
  const hasAid = Boolean(aid.name) && aid.claimAmount > 0;
  const aidCovers = hasAid && aid.status !== 'rejected' ? aid.claimAmount : 0;
  const patientShare = round2(Math.max(0, v.fee - aidCovers));
  const patientPaid = sum(v.payments || []);
  const aidOutstanding = !hasAid ? 0
    : ['not_claimed', 'submitted'].includes(aid.status) ? aid.claimAmount
      : aid.status === 'part_paid' ? round2(Math.max(0, aid.claimAmount - aid.amountReceived)) : 0;
  return {
    patientShare,
    patientPaid,
    patientOwes: round2(Math.max(0, patientShare - patientPaid)),
    aidOutstanding,
  };
}

const staffName = (u) => (u && typeof u === 'object' ? { _id: u._id, name: u.name } : u);

function present(v) {
  const o = typeof v.toObject === 'function' ? v.toObject() : v;
  return {
    ...o,
    createdBy: staffName(o.createdBy),
    payments: (o.payments || []).map((p) => ({ ...p, createdBy: staffName(p.createdBy) })),
    money: visitMoney(o),
  };
}

const populateVisit = (q) => q
  .populate('patient', 'name fileNumber phone medicalAidName medicalAidNumber medicalAidSuffix')
  .populate('createdBy', 'name')
  .populate('payments.createdBy', 'name');

// ---- Patients ----
router.get('/patients', requireStaff('register.view'), wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q.length < 2) return res.json([]);
  const re = new RegExp(escapeRe(q), 'i');
  res.json(await Patient.find({ $or: [{ name: re }, { fileNumber: re }, { phone: re }] }).sort({ name: 1 }).limit(10).lean());
}));

// Names already used, to suggest while typing.
router.get('/medical-aids', requireStaff('register.view'), wrap(async (req, res) => {
  const [a, b] = await Promise.all([Patient.distinct('medicalAidName'), Visit.distinct('medicalAid.name')]);
  res.json([...new Set([...a, ...b].filter(Boolean))].sort((x, y) => x.localeCompare(y)));
}));

const PATIENT_FIELDS = ['name', 'fileNumber', 'phone', 'medicalAidName', 'medicalAidNumber', 'medicalAidSuffix'];
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, typeof obj[k] === 'string' ? obj[k].trim() : obj[k]]));

async function createPatient(data, user) {
  const fields = pick(data, PATIENT_FIELDS);
  if (!fields.name) throw Object.assign(new Error("Enter the patient's name"), { status: 400 });
  if (!fields.fileNumber) delete fields.fileNumber;
  try {
    return await Patient.create({ ...fields, createdBy: user._id });
  } catch (err) {
    if (err?.code === 11000) throw Object.assign(new Error('Another patient already has that file number'), { status: 409 });
    throw err;
  }
}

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

  const [visits, laterPayments, aidReceipts, expenses] = await Promise.all([
    populateVisit(Visit.find({ day })).sort({ createdAt: 1 }),
    populateVisit(Visit.find({ day: { $ne: day }, 'payments.day': day })),
    populateVisit(Visit.find({ 'medicalAid.receivedDay': day })),
    can(user, 'expenses.view')
      ? Expense.find({ day, ...(!can(user, 'salaries.manage') && { kind: { $ne: 'salary' } }) })
        .populate('createdBy', 'name').sort({ createdAt: 1 })
      : [],
  ]);

  // Money in on this day, by method and currency
  const moneyIn = Object.fromEntries([...PAY_METHODS, 'medical_aid'].map((m) => [m, zeroTotals()]));
  for (const v of [...visits, ...laterPayments]) {
    for (const p of v.payments) if (p.day === day) moneyIn[p.method][v.currency] = round2(moneyIn[p.method][v.currency] + p.amount);
  }
  for (const v of aidReceipts) {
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
    aidReceipts: aidReceipts.map(present),
    expenses: expenses.map((e) => ({ ...e.toObject(), createdBy: staffName(e.createdBy) })),
    totals: {
      seen: visits.length,
      newPatients: visits.filter((v) => v.isNewPatient).length,
      billed,
      moneyIn,
      totalIn,
      patientOwes,
      aidOutstanding,
      ...(canMoney && { moneyOut }),
    },
  });
}));

// ---- Visits ----
function readMedicalAid(body, existing = {}) {
  const aid = { ...existing };
  if (body?.name !== undefined) aid.name = String(body.name || '').trim();
  if (body?.memberNumber !== undefined) aid.memberNumber = String(body.memberNumber || '').trim();
  if (body?.memberSuffix !== undefined) aid.memberSuffix = String(body.memberSuffix || '').trim();
  if (body?.claimAmount !== undefined) aid.claimAmount = round2(body.claimAmount);
  return aid;
}

function checkVisitMoney({ currency, fee, medicalAid }) {
  if (!CURRENCIES.includes(currency)) return 'Pick USD or ZiG';
  if (!(Number(fee) >= 0)) return 'Enter the fee';
  if (medicalAid?.claimAmount > 0 && !medicalAid.name) return 'Enter the medical aid name';
  if (medicalAid?.claimAmount > fee) return "The medical aid amount can't be more than the fee";
  return null;
}

router.post('/visits', requireStaff('visits.record'), wrap(async (req, res) => {
  const b = req.body || {};
  const day = b.day || today();
  if (!isDay(day)) return bad(res, 'Pick a valid date');
  if (day > today()) return bad(res, "You can't record a visit for a future date");
  if (b.reason && !VISIT_REASONS.includes(b.reason)) return bad(res, 'Pick a reason for the visit');

  const medicalAid = readMedicalAid(b.medicalAid, { claimAmount: 0, status: 'not_claimed', amountReceived: 0 });
  const fee = round2(b.fee);
  const problem = checkVisitMoney({ currency: b.currency, fee, medicalAid });
  if (problem) return bad(res, problem);

  const payment = b.payment && Number(b.payment.amount) > 0 ? b.payment : null;
  if (payment && !PAY_METHODS.includes(payment.method)) return bad(res, 'Pick how they paid');

  let patient;
  if (b.patientId) {
    if (!validId(b.patientId) || !(patient = await Patient.findById(b.patientId))) return bad(res, 'Patient not found', 404);
  } else {
    try { patient = await createPatient(b.patient, req.user); } catch (err) { if (err.status) return bad(res, err.message, err.status); throw err; }
  }
  if (medicalAid.claimAmount > 0) {
    // Remember the patient's latest aid details for next time.
    patient.medicalAidName = medicalAid.name;
    if (medicalAid.memberNumber) patient.medicalAidNumber = medicalAid.memberNumber;
    if (medicalAid.memberSuffix) patient.medicalAidSuffix = medicalAid.memberSuffix;
    await patient.save();
  }

  const isNewPatient = !(await Visit.exists({ patient: patient._id }));
  const visit = new Visit({
    day, patient: patient._id, isNewPatient, reason: b.reason || 'consultation', notes: b.notes,
    currency: b.currency, fee, medicalAid, createdBy: req.user._id,
  });
  if (payment) {
    const owes = visitMoney(visit).patientOwes;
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
  const problem = checkVisitMoney(next);
  if (problem) return bad(res, problem);
  Object.assign(v, pick(b, ['reason', 'notes']), { currency: next.currency, fee: next.fee });
  v.medicalAid = next.medicalAid;
  if (visitMoney(v).patientPaid > visitMoney(v).patientShare) return bad(res, "The patient has already paid more than that");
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

// Medical aid claim progress: submitted, paid, part paid or rejected.
router.patch('/visits/:id/claim', requireStaff('payments.record'), wrap(async (req, res) => {
  const v = await findVisit(req, res);
  if (!v) return;
  if (!(v.medicalAid?.name && v.medicalAid.claimAmount > 0)) return bad(res, 'This visit has no medical aid claim');
  const { status } = req.body || {};
  if (!CLAIM_STATUSES.includes(status)) return bad(res, 'Pick a claim status');
  const aid = v.medicalAid;
  let received = 0;
  if (status === 'paid') received = aid.claimAmount;
  if (status === 'part_paid') {
    received = round2(req.body.amountReceived);
    if (!(received > 0 && received < aid.claimAmount)) return bad(res, 'Enter how much the medical aid paid (less than the claim)');
  }
  const day = req.body.day || today();
  if (!isDay(day)) return bad(res, 'Pick a valid date');
  aid.status = status;
  aid.amountReceived = received;
  aid.receivedDay = received > 0 ? day : undefined;
  if (visitMoney(v).patientPaid > visitMoney(v).patientShare) {
    return bad(res, 'The patient has paid more than their share would be. Remove a patient payment first');
  }
  await v.save();
  res.json(present(await populateVisit(Visit.findById(v._id))));
}));

// The patient pays (all or part of) what they owe, on any day.
router.post('/visits/:id/payments', requireStaff('payments.record'), wrap(async (req, res) => {
  const v = await findVisit(req, res);
  if (!v) return;
  const { method, note } = req.body || {};
  const amount = round2(req.body?.amount);
  const day = req.body?.day || today();
  if (!isDay(day) || day > today()) return bad(res, 'Pick a valid date');
  if (!PAY_METHODS.includes(method)) return bad(res, 'Pick how they paid');
  if (!(amount > 0)) return bad(res, 'Enter the amount paid');
  const owes = visitMoney(v).patientOwes;
  if (amount > owes) return bad(res, `That's more than the patient owes (${owes} ${v.currency})`);
  v.payments.push({ day, method, amount, note, createdBy: req.user._id });
  await v.save();
  res.status(201).json(present(await populateVisit(Visit.findById(v._id))));
}));

router.delete('/visits/:id/payments/:pid', requireStaff('payments.record'), wrap(async (req, res) => {
  const v = await findVisit(req, res);
  if (!v) return;
  const p = v.payments.id(req.params.pid);
  if (!p) return bad(res, 'Payment not found', 404);
  if (!canChange(req.user, p, today())) return bad(res, 'Only a manager can remove this now', 403);
  p.deleteOne();
  await v.save();
  res.json(present(await populateVisit(Visit.findById(v._id))));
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
