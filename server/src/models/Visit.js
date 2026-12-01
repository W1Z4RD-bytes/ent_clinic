import mongoose from 'mongoose';
import { CURRENCIES, PAY_METHODS, CLAIM_STATUSES, money } from '../lib/money.js';

export const VISIT_REASONS = ['consultation', 'review', 'procedure', 'other'];

// Money the patient paid towards this visit. A payment can come in on a later
// day than the visit; it counts towards the day it was received.
const paymentSchema = new mongoose.Schema(
  {
    day: { type: String, required: true },
    method: { type: String, enum: PAY_METHODS, required: true },
    amount: { ...money, required: true },
    note: { type: String, trim: true, maxlength: 200 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// One patient seen on one day.
const visitSchema = new mongoose.Schema(
  {
    day: { type: String, required: true, index: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    isNewPatient: { type: Boolean, default: false },
    reason: { type: String, enum: VISIT_REASONS, default: 'consultation' },
    notes: { type: String, trim: true, maxlength: 500 },
    currency: { type: String, enum: CURRENCIES, required: true },
    fee: { ...money, required: true },
    medicalAid: {
      name: { type: String, trim: true, maxlength: 80 },
      memberNumber: { type: String, trim: true, maxlength: 60 },
      // Who on the membership this is: e.g. 00 for the main member, 01, 02 for dependants.
      memberSuffix: { type: String, trim: true, maxlength: 10 },
      claimAmount: { ...money, default: 0 },
      status: { type: String, enum: CLAIM_STATUSES, default: 'not_claimed' },
      amountReceived: { ...money, default: 0 },
      receivedDay: String,
    },
    payments: [paymentSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

visitSchema.index({ 'payments.day': 1 });
visitSchema.index({ 'medicalAid.receivedDay': 1 });

export default mongoose.model('Visit', visitSchema);
