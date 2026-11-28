import { Router } from 'express';
import Settings from '../models/Settings.js';
import Service from '../models/Service.js';
import TeamMember from '../models/TeamMember.js';
import Article from '../models/Article.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ---- Public reads ----
router.get('/settings', wrap(async (req, res) => {
  res.json((await Settings.findOne().lean()) || {});
}));

router.get('/services', wrap(async (req, res) => {
  const filter = req.query.category ? { category: req.query.category } : {};
  res.json(await Service.find(filter).sort({ order: 1, title: 1 }).lean());
}));

router.get('/services/:slug', wrap(async (req, res) => {
  const service = await Service.findOne({ slug: req.params.slug }).lean();
  if (!service) return res.status(404).json({ error: 'Service not found' });
  res.json(service);
}));

router.get('/team', wrap(async (req, res) => {
  res.json(await TeamMember.find().sort({ order: 1 }).lean());
}));

router.get('/articles', wrap(async (req, res) => {
  const filter = { published: true };
  if (req.query.type) filter.type = req.query.type;
  res.json(await Article.find(filter).sort({ publishedAt: -1 }).lean());
}));

router.get('/articles/:slug', wrap(async (req, res) => {
  const article = await Article.findOne({ slug: req.params.slug, published: true }).lean();
  if (!article) return res.status(404).json({ error: 'Article not found' });
  res.json(article);
}));

// ---- Admin edits ----
router.put('/settings', requireAdmin, wrap(async (req, res) => {
  res.json(await Settings.findOneAndUpdate({}, req.body, { new: true, upsert: true, runValidators: true }));
}));

const crud = (path, Model) => {
  router.post(`/${path}`, requireAdmin, wrap(async (req, res) => res.status(201).json(await Model.create(req.body))));
  router.put(`/${path}/:id`, requireAdmin, wrap(async (req, res) => {
    const doc = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Not found' });
    res.json(doc);
  }));
  router.delete(`/${path}/:id`, requireAdmin, wrap(async (req, res) => {
    await Model.findByIdAndDelete(req.params.id);
    res.status(204).end();
  }));
};
crud('services', Service);
crud('team', TeamMember);
crud('articles', Article);

export default router;
