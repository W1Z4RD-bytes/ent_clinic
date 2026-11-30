// Simple protection for admin routes: send the ADMIN_KEY in the "x-admin-key" header.
// Good enough to start; swap for proper staff logins later if needed.
import crypto from 'node:crypto';

const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export default function requireAdmin(req, res, next) {
  const key = process.env.ADMIN_KEY;
  if (!key || key === 'change-me-to-a-long-random-string') {
    return res.status(503).json({ error: 'Admin access is not configured. Set ADMIN_KEY in server/.env.' });
  }
  if (!same(req.get('x-admin-key') || '', key)) return res.status(401).json({ error: 'Wrong password' });
  next();
}
