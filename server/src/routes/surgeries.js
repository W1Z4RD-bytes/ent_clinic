import { Router } from 'express';
import mongoose from 'mongoose';
import Surgery from '../models/Surgery.js';
import { requireStaff } from '../middleware/auth.js';
import { canChange, dayOf } from '../lib/permissions.js';
import { PAY_METHODS, isDay, round2 } from '../lib/money.js';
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
const TEXT_FIELDS = ['procedure', 'hospital', 'surgeon', 'notes'];

// ?show=open (default), settled or all
router.get('/surgeries', requireStaff('surgery.view'), wrap(async (req, res) => {
  const show = req.query.show || 'open';
  const open = { $or: [{ patientOwes: { $gt: 0 } }, { aidOutstanding: { $gt: 0 } }] };
  let filter = {};
  if (show === 'open') filter = open;
  let docs = await populateAccount(Surgery.find(filter)).sort({ day: -1 });
  if (show === 'settled') docs = docs.filter((d) => !(d.patientOwes > 0 || d.aidOutstanding > 0));
  res.json(docs.slice(0, 300).map(present));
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
    ...pick(b, TEXT_FIELDS), day, patient: patient._id, currency: b.currency, fee, medicalAid, createdBy: req.user._id,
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

// Correct the details (manager, or whoever opened it on the same day).
router.patch('/surgeries/:id', requireStaff('surgery.open'), wrap(async (req, res) => {
  const doc = await findSurgery(req, res);
  if (!doc) return;
  if (!canChange(req.user, doc, today())) return bad(res, 'Only a manager can change this now', 403);
  const b = req.body || {};
  if (b.day !== undefined && !isDay(b.day)) return bad(res, 'Pick the date of surgery');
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
  Object.assign(doc, pick(b, TEXT_FIELDS), b.day ? { day: b.day } : {}, { currency: next.currency, fee: next.fee });
  doc.medicalAid = next.medicalAid;
  const m = accountMoney(doc);
  if (m.patientPaid > m.patientShare) return bad(res, 'The patient has already paid more than that');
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
