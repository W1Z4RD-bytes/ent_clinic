import { Router } from 'express';
import AppointmentRequest from '../models/AppointmentRequest.js';
import Referral from '../models/Referral.js';
import { requireStaff } from '../middleware/auth.js';
import { notifyClinic } from '../lib/notify.js';

const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

// Public: patients request an appointment
router.post('/appointments', wrap(async (req, res) => {
  const data = pick(req.body, ['name', 'phone', 'email', 'preferredDate', 'reason', 'medicalAid']);
  const doc = await AppointmentRequest.create(data);
  res.status(201).json({ ok: true, id: doc._id });
  notifyClinic(`New appointment request: ${doc.name}`, {
    Name: doc.name, Phone: doc.phone, Email: doc.email, 'Preferred date': doc.preferredDate,
    'Medical aid': doc.medicalAid, Reason: doc.reason,
  });
}));

// Public: doctors send a referral
router.post('/referrals', wrap(async (req, res) => {
  const data = pick(req.body, ['doctorName', 'practice', 'doctorPhone', 'doctorEmail', 'patientName', 'patientPhone', 'urgency', 'clinicalNotes']);
  const doc = await Referral.create(data);
  res.status(201).json({ ok: true, id: doc._id });
  notifyClinic(`${doc.urgency === 'urgent' ? 'URGENT ' : ''}New referral from ${doc.doctorName}`, {
    'Referring doctor': doc.doctorName, Practice: doc.practice, 'Doctor phone': doc.doctorPhone, 'Doctor email': doc.doctorEmail,
    Patient: doc.patientName, 'Patient phone': doc.patientPhone, Urgency: doc.urgency, 'Clinical notes': doc.clinicalNotes,
  });
}));

// Staff: view and update requests
const staff = requireStaff('requests.view');
router.get('/appointments', staff, wrap(async (req, res) => {
  res.json(await AppointmentRequest.find().sort({ createdAt: -1 }).lean());
}));
router.get('/referrals', staff, wrap(async (req, res) => {
  res.json(await Referral.find().sort({ createdAt: -1 }).lean());
}));
router.patch('/appointments/:id', staff, wrap(async (req, res) => {
  res.json(await AppointmentRequest.findByIdAndUpdate(req.params.id, pick(req.body, ['status']), { new: true, runValidators: true }));
}));
router.patch('/referrals/:id', staff, wrap(async (req, res) => {
  res.json(await Referral.findByIdAndUpdate(req.params.id, pick(req.body, ['status']), { new: true, runValidators: true }));
}));

export default router;
