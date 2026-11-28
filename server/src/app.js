import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import contentRoutes from './routes/content.js';
import requestRoutes from './routes/requests.js';

export function createApp() {
  const app = express();
  const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim());

  app.use(helmet());
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api', contentRoutes);
  app.use('/api', requestRoutes);

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: 'Please check the form', fields: Object.keys(err.errors) });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}
