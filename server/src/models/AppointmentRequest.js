import mongoose from 'mongoose';

const appointmentRequestSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    email: { type: String, trim: true, maxlength: 160 },
    preferredDate: String,
    reason: { type: String, trim: true, maxlength: 2000 },
    medicalAid: { type: String, trim: true, maxlength: 120 },
    status: { type: String, enum: ['new', 'contacted', 'booked', 'closed'], default: 'new' },
  },
  { timestamps: true }
);

export default mongoose.model('AppointmentRequest', appointmentRequestSchema);
