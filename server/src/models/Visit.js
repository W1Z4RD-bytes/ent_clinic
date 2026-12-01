import mongoose from 'mongoose';
import { accountSchema } from '../lib/accounts.js';

export const VISIT_REASONS = ['consultation', 'review', 'procedure', 'other'];

// One patient seen on one day: the fee, any medical aid claim, and the
// patient's payments (which can come in on later days).
const visitSchema = accountSchema({
  day: { type: String, required: true, index: true },
  isNewPatient: { type: Boolean, default: false },
  reason: { type: String, enum: VISIT_REASONS, default: 'consultation' },
  notes: { type: String, trim: true, maxlength: 500 },
});

export default mongoose.model('Visit', visitSchema);
