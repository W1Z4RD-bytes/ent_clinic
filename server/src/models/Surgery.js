import mongoose from 'mongoose';
import { accountSchema } from '../lib/accounts.js';

// A surgery account: the total fee, the part the medical aid covers, and the
// patient's copayment, paid off over time until it's settled.
const surgerySchema = accountSchema({
  day: { type: String, required: true, index: true }, // date of surgery
  procedure: { type: String, required: true, trim: true, maxlength: 160 },
  hospital: { type: String, trim: true, maxlength: 120 },
  surgeon: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, trim: true, maxlength: 1000 },
});

export default mongoose.model('Surgery', surgerySchema);
