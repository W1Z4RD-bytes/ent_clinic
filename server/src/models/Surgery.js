import mongoose from 'mongoose';
import { accountSchema } from '../lib/accounts.js';

export const SURGERY_STATUSES = ['booked', 'done', 'cancelled'];

// A surgery account: the total fee, the part the medical aid covers, and the
// patient's copayment, paid off over time until it's settled.
// A procedure booked for a future date starts as "booked": it shows under
// Upcoming and only counts as owing once it's marked done.
const surgerySchema = accountSchema({
  day: { type: String, required: true, index: true }, // date of surgery
  status: { type: String, enum: SURGERY_STATUSES, default: 'done', index: true },
  time: { type: String, trim: true, maxlength: 20 },
  authNumber: { type: String, trim: true, maxlength: 60 }, // medical aid authorisation
  procedure: { type: String, required: true, trim: true, maxlength: 160 },
  hospital: { type: String, trim: true, maxlength: 120 },
  surgeon: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, trim: true, maxlength: 1000 },
});

export default mongoose.model('Surgery', surgerySchema);
