import mongoose from 'mongoose';

// A clinic patient. Visits (and later surgery accounts) point to this.
const patientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    fileNumber: { type: String, trim: true, maxlength: 40 },
    phone: { type: String, trim: true, maxlength: 40 },
    medicalAidName: { type: String, trim: true, maxlength: 80 },
    medicalAidNumber: { type: String, trim: true, maxlength: 60 },
    medicalAidSuffix: { type: String, trim: true, maxlength: 10 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// File numbers are optional, but two patients can't share one.
patientSchema.index(
  { fileNumber: 1 },
  { unique: true, partialFilterExpression: { fileNumber: { $type: 'string', $gt: '' } } }
);
patientSchema.index({ name: 1 });

export default mongoose.model('Patient', patientSchema);
