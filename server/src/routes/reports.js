import { Router } from 'express';
import Visit from '../models/Visit.js';
import Surgery from '../models/Surgery.js';
import Expense from '../models/Expense.js';
import { requireStaff } from '../middleware/auth.js';
import { can, dayOf } from '../lib/permissions.js';
import { isDay } from '../lib/money.js';
import { computeReport, shift, daysIn } from '../lib/reportMath.js';
import { owingList } from './accounts.js';

// Weekly or monthly report. Doctors see patients, surgeries, income and
// what's owed; managers also see money out, salaries and profit.
const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const bad = (res, error, status = 400) => res.status(status).json({ error });

const inRange = (from, to) => ({ $gte: from, $lte: to });

export async function buildReport(from, to, { finance }) {
  const range = inRange(from, to);
  const [visits, visitPays, surgeryPays, visitAid, surgeryAid, surgeries, expenses, visitWaivers, surgeryWaivers] = await Promise.all([
    Visit.find({ day: range }).lean(),
    Visit.find({ 'payments.day': range }).lean(),
    Surgery.find({ 'payments.day': range }).lean(),
    Visit.find({ 'medicalAid.receivedDay': range }).lean(),
    Surgery.find({ 'medicalAid.receivedDay': range }).lean(),
    Surgery.find({ day: range }).populate('patient', 'name').lean(),
    finance ? Expense.find({ day: range }).lean() : [],
    Visit.find({ 'waivers.day': range }).populate('patient', 'name').lean(),
    Surgery.find({ 'waivers.day': range }).populate('patient', 'name').lean(),
  ]);

  return computeReport({ from, to, finance, visits, visitPays, surgeryPays, visitAid, surgeryAid, surgeries, expenses, visitWaivers, surgeryWaivers });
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
      surgeries: previous.surgeries.done, totalIn: previous.totalIn, waived: previous.waived,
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
