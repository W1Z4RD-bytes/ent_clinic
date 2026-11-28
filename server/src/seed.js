// Fills the database with placeholder content. Run: npm run seed
// Warning: this replaces existing services, team, articles and settings.
import 'dotenv/config';
import mongoose from 'mongoose';
import Settings from './models/Settings.js';
import Service from './models/Service.js';
import TeamMember from './models/TeamMember.js';
import Article from './models/Article.js';
import * as data from './data/seedData.js';

export async function seed() {
  await Promise.all([Settings.deleteMany({}), Service.deleteMany({}), TeamMember.deleteMany({}), Article.deleteMany({})]);
  await Settings.create(data.settings);
  await Service.insertMany(data.services);
  await TeamMember.insertMany(data.team);
  await Article.insertMany(data.articles);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ent_clinic');
  await seed();
  console.log('Database seeded with placeholder content');
  await mongoose.disconnect();
}
