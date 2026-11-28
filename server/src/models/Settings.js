import mongoose from 'mongoose';

// One document holding the clinic's contact details.
// When the clinic moves, update this single record and the whole site follows.
const settingsSchema = new mongoose.Schema(
  {
    clinicName: { type: String, default: 'The ENT Head & Neck Clinic' },
    tagline: String,
    address: String,
    landmark: String, // e.g. "Opposite Twin Rivers School"
    city: String,
    country: String,
    mapEmbedUrl: String,
    mapLinkUrl: String, // opens Google Maps for directions
    phone: String,
    altPhone: String, // second number, shown after the main one
    whatsapp: String, // international format without "+", e.g. 263771234567
    email: String,
    bookingsContact: String, // who answers booking calls, e.g. "Mutsa Guta, our receptionist"
    hours: [{ days: String, time: String }],
    emergencyNote: String,
    medicalAids: [String],
    hospitals: [String],
    movingNotice: String, // shown as a banner when set, e.g. "We're moving in 2027"
    social: { facebook: String, instagram: String, linkedin: String },
  },
  { timestamps: true }
);

export default mongoose.model('Settings', settingsSchema);
