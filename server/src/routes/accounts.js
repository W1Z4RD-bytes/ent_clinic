import { Router } from 'express';
import mongoose from 'mongoose';
import Visit from '../models/Visit.js';
import Surgery from '../models/Surgery.js';
import { requireStaff } from '../middleware/auth.js';
import { canChange, dayOf } from '../lib/permissions.js';
import { PAY_METHODS, CLAIM_STATUSES, isDay, round2, overCovered } from '../lib/money.js';
import { accountMoney, present, populateAccount } from '../lib/accounts.js';
import { computeOwing } from '../lib/reportMath.js';

// Payments and medical aid claim progress, the same for visits and surgery
// accounts. Plus the "who owes" list across both.
const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const today = () => dayOf(new Date());
const bad = (res, error, status = 400) => res.status(status).json({ error });

const KINDS = { visits: Visit, surgeries: Surgery };

async function findAccount(req, res) {
  const Model = KINDS[req.params.kind];
  if (!Model || !mongoose.isValidObjectId(req.params.id)) { bad(res, 'Not found', 404); return null; }
  const doc = await Model.findById(req.params.id);
  if (!doc) { bad(res, 'Not found', 404); return null; }
  return doc;
}

const reply = async (req, res, doc, status = 200) => {
  const Model = KINDS[req.params.kind];
  res.status(status).json(present(await populateAccount(Model.findById(doc._id))));
};

// Medical aid claim progress: submitted, paid, part paid or rejected.
router.patch('/:kind(visits|surgeries)/:id/claim', requireStaff('payments.record'), wrap(async (req, res) => {
  const doc = await findAccount(req, res);
  if (!doc) return;
  if (!(doc.medicalAid?.name && doc.medicalAid.claimAmount > 0)) return bad(res, 'There is no medical aid claim on this');
  const { status } = req.body || {};
  if (!CLAIM_STATUSES.includes(status)) return bad(res, 'Pick a claim status');
  const aid = doc.medicalAid;
  let received = 0;
  if (status === 'paid') received = aid.claimAmount;
  if (status === 'part_paid') {
    received = round2(req.body.amountReceived);
    if (!(received > 0 && received < aid.claimAmount)) return bad(res, 'Enter how much the medical aid paid (less than the claim)');
  }
  const day = req.body.day || today();
  if (!isDay(day) || day > today()) return bad(res, 'Pick a valid date');
  aid.status = status;
  aid.amountReceived = received;
  aid.receivedDay = received > 0 ? day : undefined;
  if (overCovered(accountMoney(doc))) {
    return bad(res, "The patient's payments and waivers would be more than their share. Remove a payment or waiver first");
  }
  await doc.save();
  await reply(req, res, doc);
}));

// The patient pays all or part of what they owe, on any day.
router.post('/:kind(visits|surgeries)/:id/payments', requireStaff('payments.record'), wrap(async (req, res) => {
  const doc = await findAccount(req, res);
  if (!doc) return;
  const { method, note } = req.body || {};
  const amount = round2(req.body?.amount);
  const day = req.body?.day || today();
  if (!isDay(day) || day > today()) return bad(res, 'Pick a valid date');
  if (!PAY_METHODS.includes(method)) return bad(res, 'Pick how they paid');
  if (!(amount > 0)) return bad(res, 'Enter the amount paid');
  const owes = accountMoney(doc).patientOwes;
  if (amount > owes) return bad(res, `That's more than the patient owes (${owes} ${doc.currency})`);
  doc.payments.push({ day, method, amount, note, createdBy: req.user._id });
  await doc.save();
  await reply(req, res, doc, 201);
}));

router.delete('/:kind(visits|surgeries)/:id/payments/:pid', requireStaff('payments.record'), wrap(async (req, res) => {
  const doc = await findAccount(req, res);
  if (!doc) return;
  const p = doc.payments.id(req.params.pid);
  if (!p) return bad(res, 'Payment not found', 404);
  if (!canChange(req.user, p, today())) return bad(res, 'Only a manager can remove this now', 403);
  p.deleteOne();
  await doc.save();
  await reply(req, res, doc);
}));

// Waive all or part of what the patient still owes (managers only).
router.post('/:kind(visits|surgeries)/:id/waivers', requireStaff('waivers.give'), wrap(async (req, res) => {
  const doc = await findAccount(req, res);
  if (!doc) return;
  if (doc.status === 'cancelled') return bad(res, 'This booking is cancelled');
  const amount = round2(req.body?.amount);
  const reason = String(req.body?.reason || '').trim();
  if (!(amount > 0)) return bad(res, 'Enter the amount to waive');
  if (!reason) return bad(res, 'Say why it is being waived');
  const owes = accountMoney(doc).patientOwes;
  if (amount > owes) return bad(res, `That's more than the patient owes (${owes} ${doc.currency})`);
  doc.waivers.push({ day: today(), amount, reason, createdBy: req.user._id });
  await doc.save();
  await reply(req, res, doc, 201);
}));

router.delete('/:kind(visits|surgeries)/:id/waivers/:wid', requireStaff('waivers.give'), wrap(async (req, res) => {
  const doc = await findAccount(req, res);
  if (!doc) return;
  const w = doc.waivers.id(req.params.wid);
  if (!w) return bad(res, 'Waiver not found', 404);
  w.deleteOne();
  await doc.save();
  await reply(req, res, doc);
}));

// ---- Who owes ----
// Every visit or surgery account where the patient or the medical aid still
// owes money, oldest first, with totals by age (see computeOwing).
export async function owingList(asOf = today()) {
  const open = { $or: [{ patientOwes: { $gt: 0 } }, { aidOutstanding: { $gt: 0 } }] };
  const [visits, surgeries] = await Promise.all([
    populateAccount(Visit.find(open)),
    populateAccount(Surgery.find(open)),
  ]);
  return computeOwing([
    ...visits.map((d) => ({ kind: 'visit', ...present(d) })),
    ...surgeries.map((d) => ({ kind: 'surgery', ...present(d) })),
  ], asOf);
}

router.get('/owing', requireStaff('owing.view'), wrap(async (req, res) => {
  res.json(await owingList());
}));

export default router;
