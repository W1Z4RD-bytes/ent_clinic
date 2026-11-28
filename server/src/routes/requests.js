import { Router } from 'express';
import AppointmentRequest from '../models/AppointmentRequest.js';
import Referral from '../models/Referral.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

// Public: patients request an appointment
router.post('/appointments', wrap(async (req, res) => {
  const data = pick(req.body, ['name', 'phone', 'email', 'preferredDate', 'reason', 'medicalAid']);
  const doc = await AppointmentRequest.create(data);
  res.status(201).json({ ok: true, id: doc._id });
}));

// Public: doctors send a referral
router.post('/referrals', wrap(async (req, res) => {
  const data = pick(req.body, ['doctorName', 'practice', 'doctorPhone', 'doctorEmail', 'patientName', 'patientPhone', 'urgency', 'clinicalNotes']);
  const doc = await Referral.create(data);
  res.status(201).json({ ok: true, id: doc._id });
}));

// Admin: view and update requests
router.get('/appointments', requireAdmin, wrap(async (req, res) => {
  res.json(await AppointmentRequest.find().sort({ createdAt: -1 }).lean());
}));
router.get('/referrals', requireAdmin, wrap(async (req, res) => {
  res.json(await Referral.find().sort({ createdAt: -1 }).lean());
}));
router.patch('/appointments/:id', requireAdmin, wrap(async (req, res) => {
  res.json(await AppointmentRequest.findByIdAndUpdate(req.params.id, pick(req.body, ['status']), { new: true, runValidators: true }));
}));
router.patch('/referrals/:id', requireAdmin, wrap(async (req, res) => {
  res.json(await Referral.findByIdAndUpdate(req.params.id, pick(req.body, ['status']), { new: true, runValidators: true }));
}));

export default router;
