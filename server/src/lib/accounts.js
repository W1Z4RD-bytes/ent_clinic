// Shared by visits and surgery accounts: both have a fee, an optional medical
// aid claim, and payments from the patient over time.
import mongoose from 'mongoose';
import Patient from '../models/Patient.js';
import { CURRENCIES, PAY_METHODS, CLAIM_STATUSES, money, round2 } from './money.js';

const sum = (list) => round2(list.reduce((t, x) => t + (Number(x.amount) || 0), 0));

// What the patient and the medical aid each still owe.
export function accountMoney(a) {
  const aid = a.medicalAid || {};
  const hasAid = Boolean(aid.name) && aid.claimAmount > 0;
  const aidCovers = hasAid && aid.status !== 'rejected' ? aid.claimAmount : 0;
  const patientShare = round2(Math.max(0, (a.fee || 0) - aidCovers));
  const patientPaid = sum(a.payments || []);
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

// ---- Schema pieces ----
// Money the patient paid. It counts towards the day it was received.
export const paymentSchema = new mongoose.Schema(
  {
    day: { type: String, required: true },
    method: { type: String, enum: PAY_METHODS, required: true },
    amount: { ...money, required: true },
    note: { type: String, trim: true, maxlength: 200 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const medicalAidFields = {
  name: { type: String, trim: true, maxlength: 80 },
  memberNumber: { type: String, trim: true, maxlength: 60 },
  // Who on the membership this is: e.g. 00 for the main member, 01, 02 for dependants.
  memberSuffix: { type: String, trim: true, maxlength: 10 },
  claimAmount: { ...money, default: 0 },
  status: { type: String, enum: CLAIM_STATUSES, default: 'not_claimed' },
  amountReceived: { ...money, default: 0 },
  receivedDay: String,
};

// Adds the shared fields, and keeps stored balances up to date so the
// "who owes" list can find open accounts quickly.
export function accountSchema(fields) {
  const schema = new mongoose.Schema(
    {
      ...fields,
      patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
      currency: { type: String, enum: CURRENCIES, required: true },
      fee: { ...money, required: true },
      medicalAid: medicalAidFields,
      payments: [paymentSchema],
      patientOwes: { ...money, default: 0 },
      aidOutstanding: { ...money, default: 0 },
      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    { timestamps: true }
  );
  schema.index({ 'payments.day': 1 });
  schema.index({ 'medicalAid.receivedDay': 1 });
  schema.index({ patientOwes: 1, aidOutstanding: 1 });
  schema.pre('validate', function updateBalances() {
    // Booked or cancelled procedures don't count as owing (deposits still count as money in).
    const counts = !this.status || this.status === 'done';
    const m = accountMoney(this);
    this.patientOwes = counts ? m.patientOwes : 0;
    this.aidOutstanding = counts ? m.aidOutstanding : 0;
  });
  return schema;
}

// ---- Request helpers ----
export const staffName = (u) => (u && typeof u === 'object' ? { _id: u._id, name: u.name } : u);

export function present(doc) {
  const o = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    ...o,
    createdBy: staffName(o.createdBy),
    payments: (o.payments || []).map((p) => ({ ...p, createdBy: staffName(p.createdBy) })),
    money: accountMoney(o),
  };
}

export const populateAccount = (q) => q
  .populate('patient', 'name fileNumber phone medicalAidName medicalAidNumber medicalAidSuffix')
  .populate('createdBy', 'name')
  .populate('payments.createdBy', 'name');

export function readMedicalAid(body, existing = {}) {
  const aid = { ...existing };
  if (body?.name !== undefined) aid.name = String(body.name || '').trim();
  if (body?.memberNumber !== undefined) aid.memberNumber = String(body.memberNumber || '').trim();
  if (body?.memberSuffix !== undefined) aid.memberSuffix = String(body.memberSuffix || '').trim();
  if (body?.claimAmount !== undefined) aid.claimAmount = round2(body.claimAmount);
  return aid;
}

export function checkAccountMoney({ currency, fee, medicalAid }) {
  if (!CURRENCIES.includes(currency)) return 'Pick USD or ZiG';
  if (!(Number(fee) >= 0)) return 'Enter the fee';
  if (medicalAid?.claimAmount > 0 && !medicalAid.name) return 'Enter the medical aid name';
  if (medicalAid?.claimAmount > fee) return "The medical aid amount can't be more than the fee";
  return null;
}

export const PATIENT_FIELDS = ['name', 'fileNumber', 'phone', 'medicalAidName', 'medicalAidNumber', 'medicalAidSuffix'];
export const pick = (obj, keys) => Object.fromEntries(
  keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, typeof obj[k] === 'string' ? obj[k].trim() : obj[k]])
);

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function createPatient(data, user) {
  const fields = pick(data, PATIENT_FIELDS);
  if (!fields.name) throw new HttpError(400, "Enter the patient's name");
  if (!fields.fileNumber) delete fields.fileNumber;
  try {
    return await Patient.create({ ...fields, createdBy: user._id });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, 'Another patient already has that file number');
    throw err;
  }
}

// Finds the chosen patient or creates a new one, and remembers their latest
// medical aid details. Throws an HttpError the route turns into a response.
export async function resolvePatient(body, medicalAid, user) {
  let patient;
  if (body.patientId) {
    if (!mongoose.isValidObjectId(body.patientId) || !(patient = await Patient.findById(body.patientId))) {
      throw new HttpError(404, 'Patient not found');
    }
  } else {
    patient = await createPatient(body.patient, user);
  }
  if (medicalAid?.claimAmount > 0) {
    patient.medicalAidName = medicalAid.name;
    if (medicalAid.memberNumber) patient.medicalAidNumber = medicalAid.memberNumber;
    if (medicalAid.memberSuffix) patient.medicalAidSuffix = medicalAid.memberSuffix;
    await patient.save();
  }
  return patient;
}

export const isHttpError = (err) => err instanceof HttpError;
