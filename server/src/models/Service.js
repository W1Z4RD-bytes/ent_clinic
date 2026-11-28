import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    category: { type: String, enum: ['Ear', 'Nose & Sinus', 'Throat', 'Head & Neck', 'Children'], required: true },
    summary: { type: String, required: true },
    symptoms: [String],
    treatments: [String],
    body: String,
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Service', serviceSchema);
