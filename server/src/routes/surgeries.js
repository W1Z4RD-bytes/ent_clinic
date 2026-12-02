import { Router } from 'express';
import mongoose from 'mongoose';
import Surgery, { SURGERY_STATUSES } from '../models/Surgery.js';
import { requireStaff } from '../middleware/auth.js';
import { can, canChange, dayOf } from '../lib/permissions.js';
import { PAY_METHODS, isDay, round2, overCovered } from '../lib/money.js';
import {
  accountMoney, present, populateAccount, readMedicalAid, checkAccountMoney, resolvePatient, isHttpError, pick,
} from '../lib/accounts.js';

// Surgery accounts: total fee, medical aid portion, the patient's copayment,
// and payments until it's settled. Claim updates and payments use the shared
// routes in accounts.js.
const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const today = () => dayOf(new Date());
const bad = (res, error, status = 400) => res.status(status).json({ error });
const TEXT_FIELDS = ['procedure', 'hospital', 'surgeon', 'notes', 'time', 'authNumber'];
// Booking details anyone who can book may change at any time.
const BOOKING_FIELDS = ['hospital', 'surgeon', 'time', 'authNumber', 'notes'];

// ?show=upcoming (booked, soonest first), open (default), settled, cancelled or all
router.get('/surgeries', requireStaff('surgery.view'), wrap(async (req, res) => {
  const show = req.query.show || 'open';
  if (show === 'upcoming') {
    const docs = await populateAccount(Surgery.find({ status: 'booked' })).sort({ day: 1 });
    return res.json(docs.map(present));
  }
  const open = { $or: [{ patientOwes: { $gt: 0 } }, { aidOutstanding: { $gt: 0 } }] };
  const filter = show === 'open' ? open : show === 'cancelled' ? { status: 'cancelled' } : {};
  let docs = await populateAccount(Surgery.find(filter)).sort({ day: -1 });
  if (show === 'settled') docs = docs.filter((d) => (d.status || 'done') === 'done' && !(d.patientOwes > 0 || d.aidOutstanding > 0));
  res.json(docs.slice(0, 300).map(present));
}));

// Booked procedures from today on, for the day register's "coming up" note.
router.get('/surgeries/upcoming-count', requireStaff('surgery.view'), wrap(async (req, res) => {
  res.json({ count: await Surgery.countDocuments({ status: 'booked' }) });
}));

router.get('/patients/:id/surgeries', requireStaff('surgery.view'), wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return bad(res, 'Patient not found', 404);
  res.json((await populateAccount(Surgery.find({ patient: req.params.id })).sort({ day: -1 })).map(present));
}));

router.post('/surgeries', requireStaff('surgery.open'), wrap(async (req, res) => {
  const b = req.body || {};
  const day = b.day || today();
  if (!isDay(day)) return bad(res, 'Pick the date of surgery');
  if (!String(b.procedure || '').trim()) return bad(res, 'Enter the procedure');
  const medicalAid = readMedicalAid(b.medicalAid, { claimAmount: 0, status: 'not_claimed', amountReceived: 0 });
  const fee = round2(b.fee);
  if (!(fee > 0)) return bad(res, 'Enter the total fee');
  const problem = checkAccountMoney({ currency: b.currency, fee, medicalAid });
  if (problem) return bad(res, problem);
  const deposit = b.payment && Number(b.payment.amount) > 0 ? b.payment : null;
  if (deposit && !PAY_METHODS.includes(deposit.method)) return bad(res, 'Pick how they paid');

  let patient;
  try { patient = await resolvePatient(b, medicalAid, req.user); } catch (err) {
    if (isHttpError(err)) return bad(res, err.message, err.status);
    throw err;
  }
  const doc = new Surgery({
    ...pick(b, TEXT_FIELDS), day, status: day > today() ? 'booked' : 'done',
    patient: patient._id, currency: b.currency, fee, medicalAid, createdBy: req.user._id,
  });
  if (deposit) {
    const owes = accountMoney(doc).patientOwes;
    if (round2(deposit.amount) > owes) return bad(res, `That's more than the copayment (${owes} ${b.currency})`);
    doc.payments.push({ day: today(), method: deposit.method, amount: deposit.amount, createdBy: req.user._id });
  }
  await doc.save();
  res.status(201).json(present(await populateAccount(Surgery.findById(doc._id))));
}));

async function findSurgery(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) { bad(res, 'Surgery account not found', 404); return null; }
  const doc = await Surgery.findById(req.params.id);
  if (!doc) { bad(res, 'Surgery account not found', 404); return null; }
  return doc;
}

// Bookings: reschedule, mark done or cancel. Anyone who can book may do this.
router.patch('/surgeries/:id/booking', requireStaff('surgery.open'), wrap(async (req, res) => {
  const doc = await findSurgery(req, res);
  if (!doc) return;
  const b = req.body || {};
  const status = b.status ?? doc.status ?? 'done';
  if (!SURGERY_STATUSES.includes(status)) return bad(res, 'Pick a status');
  if (b.day !== undefined && !isDay(b.day)) return bad(res, 'Pick the date of surgery');
  if (doc.status === 'done' && status !== 'done' && !can(req.user, 'records.change')) {
    return bad(res, 'Only a manager can undo a completed surgery', 403);
  }
  let day = b.day ?? doc.day;
  if (status === 'done' && day > today()) day = today(); // done early: it happened today
  if (status === 'booked' && day < today()) return bad(res, 'Pick a date from today onwards to book it');
  Object.assign(doc, pick(b, BOOKING_FIELDS), { day, status });
  await doc.save();
  res.json(present(await populateAccount(Surgery.findById(doc._id))));
}));

// Correct the money and details (manager, or whoever opened it on the same day).
router.patch('/surgeries/:id', requireStaff('surgery.open'), wrap(async (req, res) => {
  const doc = await findSurgery(req, res);
  if (!doc) return;
  if (!canChange(req.user, doc, today())) return bad(res, 'Only a manager can change this now', 403);
  const b = req.body || {};
  if (b.procedure !== undefined && !String(b.procedure).trim()) return bad(res, 'Enter the procedure');
  const next = {
    currency: b.currency ?? doc.currency,
    fee: b.fee !== undefined ? round2(b.fee) : doc.fee,
    medicalAid: readMedicalAid(b.medicalAid, doc.toObject().medicalAid || {}),
  };
  if (next.currency !== doc.currency && doc.payments.length) return bad(res, 'Remove the payments before changing the currency');
  if (next.medicalAid.status === 'paid') next.medicalAid.amountReceived = next.medicalAid.claimAmount;
  const problem = checkAccountMoney(next);
  if (problem) return bad(res, problem);
  // The date changes through the booking route.
  Object.assign(doc, pick(b, TEXT_FIELDS), { currency: next.currency, fee: next.fee });
  doc.medicalAid = next.medicalAid;
  if (overCovered(accountMoney(doc))) return bad(res, "The patient's payments and waivers already come to more than that");
  await doc.save();
  res.json(present(await populateAccount(Surgery.findById(doc._id))));
}));

router.delete('/surgeries/:id', requireStaff('surgery.open'), wrap(async (req, res) => {
  const doc = await findSurgery(req, res);
  if (!doc) return;
  if (!canChange(req.user, doc, today())) return bad(res, 'Only a manager can remove this now', 403);
  await Surgery.deleteOne({ _id: doc._id });
  res.json({ ok: true });
}));

export default router;
