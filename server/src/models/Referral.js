import mongoose from 'mongoose';

// Referrals sent by GPs and other doctors.
const referralSchema = new mongoose.Schema(
  {
    doctorName: { type: String, required: true, trim: true, maxlength: 120 },
    practice: { type: String, trim: true, maxlength: 160 },
    doctorPhone: { type: String, required: true, trim: true, maxlength: 40 },
    doctorEmail: { type: String, trim: true, maxlength: 160 },
    patientName: { type: String, required: true, trim: true, maxlength: 120 },
    patientPhone: { type: String, trim: true, maxlength: 40 },
    urgency: { type: String, enum: ['routine', 'soon', 'urgent'], default: 'routine' },
    clinicalNotes: { type: String, trim: true, maxlength: 4000 },
    status: { type: String, enum: ['new', 'contacted', 'booked', 'closed'], default: 'new' },
  },
  { timestamps: true }
);

export default mongoose.model('Referral', referralSchema);
