import { Router } from 'express';
import User, { usernameProblem } from '../models/User.js';
import { hashPassword, verifyPassword, passwordProblem } from '../lib/passwords.js';
import { createSession, endSession, endAllSessions } from '../lib/sessions.js';
import { permissionsFor } from '../lib/permissions.js';
import { isBlocked, recordFailure, clearFailures } from '../lib/loginLimiter.js';
import { requireStaff } from '../middleware/auth.js';
import { adminKeyConfigured, isAdminKey } from '../middleware/requireAdmin.js';

const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

export const withPermissions = (user) => ({ ...user.toPublic(), permissions: permissionsFor(user.role) });
const cleanUsername = (v) => String(v || '').trim().toLowerCase();

// Tells the sign-in page whether the first manager account still needs creating.
router.get('/auth/status', wrap(async (req, res) => {
  res.json({ needsSetup: (await User.estimatedDocumentCount()) === 0 });
}));

// First-time setup: creates the first manager. Only works while there are no
// accounts at all, and needs the ADMIN_KEY from the server settings.
router.post('/auth/setup', wrap(async (req, res) => {
  if (!adminKeyConfigured()) {
    return res.status(503).json({ error: 'Set ADMIN_KEY in the server settings first.' });
  }
  if ((await User.countDocuments()) > 0) {
    return res.status(409).json({ error: 'Setup is already done. Sign in instead.' });
  }
  const { setupKey, name, username, password } = req.body || {};
  const ipKey = [`ip:${req.ip}`];
  if (isBlocked(ipKey)) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes and try again.' });
  if (!isAdminKey(setupKey)) {
    recordFailure(ipKey);
    return res.status(401).json({ error: 'The setup key is wrong' });
  }
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Enter your full name' });
  const badUsername = usernameProblem(cleanUsername(username));
  if (badUsername) return res.status(400).json({ error: badUsername });
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem });
  const user = await User.create({
    name, username: cleanUsername(username), role: 'manager', passwordHash: await hashPassword(password),
    lastLoginAt: new Date(),
  });
  const token = await createSession(user._id);
  res.status(201).json({ token, user: withPermissions(user) });
}));

router.post('/auth/login', wrap(async (req, res) => {
  const username = cleanUsername(req.body?.username);
  const password = String(req.body?.password || '');
  const keys = [`u:${username}`, `ip:${req.ip}`];
  if (isBlocked(keys)) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes and try again.' });

  const user = username ? await User.findOne({ username }) : null;
  const ok = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!ok || !user.active) {
    recordFailure(keys);
    return res.status(401).json({ error: 'Wrong username or password' });
  }
  clearFailures(keys);
  user.lastLoginAt = new Date();
  await user.save();
  const token = await createSession(user._id);
  res.json({ token, user: withPermissions(user) });
}));

router.get('/auth/me', requireStaff(), (req, res) => res.json(withPermissions(req.user)));

router.post('/auth/logout', requireStaff(), wrap(async (req, res) => {
  await endSession(req.sessionToken);
  res.json({ ok: true });
}));

// Staff change their own password. Signs them out on other devices.
router.post('/auth/password', requireStaff(), wrap(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!(await verifyPassword(currentPassword, req.user.passwordHash))) {
    return res.status(400).json({ error: 'Your current password is wrong' });
  }
  const problem = passwordProblem(newPassword);
  if (problem) return res.status(400).json({ error: problem });
  if (newPassword === currentPassword) return res.status(400).json({ error: 'Choose a different password' });
  req.user.passwordHash = await hashPassword(newPassword);
  req.user.mustChangePassword = false;
  await req.user.save();
  await endAllSessions(req.user._id, req.sessionToken);
  res.json(withPermissions(req.user));
}));

export default router;
