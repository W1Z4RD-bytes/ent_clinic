import mongoose from 'mongoose';

// Health articles and FAQs. These help patients and help the site rank on Google.
const articleSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    type: { type: String, enum: ['article', 'faq', 'guide'], default: 'article' },
    excerpt: String,
    body: { type: String, required: true },
    published: { type: Boolean, default: true },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model('Article', articleSchema);
