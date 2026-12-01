import { Router } from 'express';
import Visit from '../models/Visit.js';
import Surgery from '../models/Surgery.js';
import Expense, { EXPENSE_CATEGORIES } from '../models/Expense.js';
import { requireStaff } from '../middleware/auth.js';
import { can, dayOf } from '../lib/permissions.js';
import { CURRENCIES, PAY_METHODS, isDay, round2, zeroTotals } from '../lib/money.js';
import { owingList } from './accounts.js';

// Weekly or monthly report. Doctors see patients, surgeries, income and
// what's owed; managers also see money out, salaries and profit.
const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const bad = (res, error, status = 400) => res.status(status).json({ error });

const add = (totals, currency, amount) => { totals[currency] = round2(totals[currency] + (Number(amount) || 0)); };
const inRange = (from, to) => ({ $gte: from, $lte: to });
const shift = (day, by) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + by); return d.toISOString().slice(0, 10); };
const daysIn = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;

export async function buildReport(from, to, { finance }) {
  const range = inRange(from, to);
  const [visits, visitPays, surgeryPays, visitAid, surgeryAid, surgeries, expenses] = await Promise.all([
    Visit.find({ day: range }).lean(),
    Visit.find({ 'payments.day': range }).lean(),
    Surgery.find({ 'payments.day': range }).lean(),
    Visit.find({ 'medicalAid.receivedDay': range }).lean(),
    Surgery.find({ 'medicalAid.receivedDay': range }).lean(),
    Surgery.find({ day: range }).populate('patient', 'name').lean(),
    finance ? Expense.find({ day: range }).lean() : [],
  ]);

  // ---- Patients ----
  const perDay = Object.fromEntries(Array.from({ length: daysIn(from, to) }, (_, i) => [shift(from, i), 0]));
  const byReason = {};
  for (const v of visits) {
    perDay[v.day] = (perDay[v.day] || 0) + 1;
    byReason[v.reason] = (byReason[v.reason] || 0) + 1;
  }
  const uniquePatients = new Set(visits.map((v) => String(v.patient))).size;
  const newPatients = visits.filter((v) => v.isNewPatient).length;
  const withAid = visits.filter((v) => v.medicalAid?.name && v.medicalAid.claimAmount > 0).length;

  // ---- Money in (by the day it was received) ----
  const moneyIn = Object.fromEntries([...PAY_METHODS, 'medical_aid'].map((m) => [m, zeroTotals()]));
  const fromSurgeries = zeroTotals();
  for (const doc of [...visitPays, ...surgeryPays]) {
    for (const p of doc.payments) {
      if (p.day < from || p.day > to) continue;
      add(moneyIn[p.method], doc.currency, p.amount);
    }
  }
  for (const doc of surgeryPays) for (const p of doc.payments) if (p.day >= from && p.day <= to) add(fromSurgeries, doc.currency, p.amount);
  for (const doc of [...visitAid, ...surgeryAid]) add(moneyIn.medical_aid, doc.currency, doc.medicalAid.amountReceived);
  for (const doc of surgeryAid) add(fromSurgeries, doc.currency, doc.medicalAid.amountReceived);
  const totalIn = zeroTotals();
  for (const byCur of Object.values(moneyIn)) for (const c of CURRENCIES) add(totalIn, c, byCur[c]);

  // ---- Billed in the period (visits seen + surgeries done) ----
  const done = surgeries.filter((s) => (s.status || 'done') === 'done');
  const billed = zeroTotals();
  for (const v of visits) add(billed, v.currency, v.fee);
  for (const s of done) add(billed, s.currency, s.fee);

  // ---- Medical aids: claims made for this period's visits and surgeries ----
  const aids = {};
  for (const doc of [...visits, ...done]) {
    const a = doc.medicalAid;
    if (!(a?.name && a.claimAmount > 0)) continue;
    const row = (aids[`${a.name}|${doc.currency}`] ||= {
      name: a.name, currency: doc.currency, claims: 0, claimed: 0, received: 0, rejected: 0, outstanding: 0,
    });
    row.claims += 1;
    row.claimed = round2(row.claimed + a.claimAmount);
    row.received = round2(row.received + (a.amountReceived || 0));
    if (a.status === 'rejected') row.rejected += 1;
    else row.outstanding = round2(row.outstanding + Math.max(0, a.claimAmount - (a.amountReceived || 0)));
  }

  // ---- Surgeries ----
  const surgeryList = surgeries.map((s) => ({
    _id: s._id, day: s.day, procedure: s.procedure, patient: s.patient?.name, hospital: s.hospital,
    status: s.status || 'done', currency: s.currency, fee: s.fee,
  })).sort((a, b) => a.day.localeCompare(b.day));

  const report = {
    from, to,
    patients: {
      visits: visits.length, uniquePatients, newPatients, returning: visits.length - newPatients, withAid,
      perDay, byReason,
    },
    surgeries: {
      done: done.length,
      booked: surgeries.filter((s) => s.status === 'booked').length,
      cancelled: surgeries.filter((s) => s.status === 'cancelled').length,
      list: surgeryList,
    },
    moneyIn, totalIn, fromSurgeries, billed,
    medicalAids: Object.values(aids).sort((a, b) => b.claimed - a.claimed),
  };

  if (finance) {
    const byCategory = {};
    const out = { expense: zeroTotals(), drawing: zeroTotals(), salary: zeroTotals() };
    const salaries = [];
    for (const e of expenses) {
      add(out[e.kind], e.currency, e.amount);
      if (e.kind === 'expense') add((byCategory[e.category] ||= zeroTotals()), e.currency, e.amount);
      if (e.kind === 'salary') salaries.push({ day: e.day, to: e.description, amount: e.amount, currency: e.currency, method: e.method });
    }
    const profit = zeroTotals();
    for (const c of CURRENCIES) profit[c] = round2(totalIn[c] - out.expense[c] - out.salary[c]);
    const afterDrawings = zeroTotals();
    for (const c of CURRENCIES) afterDrawings[c] = round2(profit[c] - out.drawing[c]);
    report.moneyOut = {
      byCategory: EXPENSE_CATEGORIES.filter((k) => byCategory[k]).map((k) => ({ category: k, ...byCategory[k] })),
      expenses: out.expense, drawings: out.drawing, salaries: out.salary, salaryList: salaries,
    };
    report.profit = profit;
    report.afterDrawings = afterDrawings;
  }
  return report;
}

// GET /reports?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/reports', requireStaff('reports.view'), wrap(async (req, res) => {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to) || from > to) return bad(res, 'Pick a valid period');
  const length = daysIn(from, to);
  if (length > 366) return bad(res, 'Pick a period of a year or less');
  const finance = can(req.user, 'reports.finance');

  const [current, previous, owing] = await Promise.all([
    buildReport(from, to, { finance }),
    buildReport(shift(from, -length), shift(from, -1), { finance }),
    owingList(dayOf(new Date())),
  ]);
  res.json({
    ...current,
    finance,
    previous: {
      from: previous.from, to: previous.to,
      visits: previous.patients.visits, newPatients: previous.patients.newPatients,
      surgeries: previous.surgeries.done, totalIn: previous.totalIn,
      ...(finance && { profit: previous.profit }),
    },
    owingNow: {
      patients: owing.totals.patients, medicalAid: owing.totals.medicalAid,
      patientsAll: owing.totals.patientsAll, medicalAidAll: owing.totals.medicalAidAll,
    },
    upcoming: (await Surgery.countDocuments({ status: 'booked' })),
  });
}));

export default router;
