import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ent_clinic';

await mongoose.connect(MONGODB_URI);
console.log('Connected to MongoDB');

createApp().listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
