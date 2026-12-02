// Protects website content editing (settings, services, team, articles).
// Lets in a signed-in manager, or a request carrying the ADMIN_KEY in the
// "x-admin-key" header (useful for scripts).
import crypto from 'node:crypto';
import { loadUser } from './auth.js';
import { can } from '../lib/permissions.js';

const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function adminKeyConfigured() {
  const key = process.env.ADMIN_KEY;
  return Boolean(key) && key !== 'change-me-to-a-long-random-string';
}

export function isAdminKey(value) {
  return adminKeyConfigured() && same(String(value || ''), process.env.ADMIN_KEY);
}

export default async function requireAdmin(req, res, next) {
  try {
    if (isAdminKey(req.get('x-admin-key'))) return next();
    const user = await loadUser(req);
    if (user && can(user, 'content.edit')) return next();
    res.status(user ? 403 : 401).json({ error: user ? "Your account doesn't have access to this" : 'Please sign in' });
  } catch (err) {
    next(err);
  }
}
