import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import helmet from 'helmet';
import contentRoutes from './routes/content.js';
import requestRoutes from './routes/requests.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import registerRoutes from './routes/register.js';
import accountRoutes from './routes/accounts.js';
import surgeryRoutes from './routes/surgeries.js';
import reportRoutes from './routes/reports.js';

export function createApp() {
  const app = express();
  // Render (and most hosts) sit behind one proxy; this gives the real visitor address for sign-in limits.
  app.set('trust proxy', 1);
  const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim());

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'style-src': ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
          'font-src': ["'self'", 'https://fonts.gstatic.com'],
          'frame-src': ['https://www.google.com', 'https://maps.google.com'],
          'img-src': ["'self'", 'data:'],
        },
      },
    })
  );
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api', authRoutes);
  app.use('/api', userRoutes);
  app.use('/api', registerRoutes);
  app.use('/api', accountRoutes);
  app.use('/api', surgeryRoutes);
  app.use('/api', reportRoutes);
  app.use('/api', contentRoutes);
  app.use('/api', requestRoutes);

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // In production, the same server also serves the built React site (client/dist)
  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '7d', index: false }));
    app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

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
