import { Router } from 'express';
import mongoose from 'mongoose';
import User, { usernameProblem } from '../models/User.js';
import { hashPassword, passwordProblem } from '../lib/passwords.js';
import { endAllSessions } from '../lib/sessions.js';
import { ROLES } from '../lib/permissions.js';
import { requireStaff } from '../middleware/auth.js';

// Managers create and look after staff accounts. Accounts are switched off
// rather than deleted, so records always show who entered them.
const router = Router();
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const manage = requireStaff('users.manage');

const isDuplicate = (err) => err?.code === 11000;

router.get('/users', manage, wrap(async (req, res) => {
  const users = await User.find().sort({ active: -1, name: 1 });
  res.json(users.map((u) => u.toPublic()));
}));

router.post('/users', manage, wrap(async (req, res) => {
  const { name, role, password } = req.body || {};
  const username = String(req.body?.username || '').trim().toLowerCase();
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Enter their full name' });
  const badUsername = usernameProblem(username);
  if (badUsername) return res.status(400).json({ error: badUsername });
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Pick a role' });
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem });
  try {
    const user = await User.create({
      name, username, role,
      passwordHash: await hashPassword(password), mustChangePassword: true, createdBy: req.user._id,
    });
    res.status(201).json(user.toPublic());
  } catch (err) {
    if (isDuplicate(err)) return res.status(409).json({ error: 'That username is already taken' });
    throw err;
  }
}));

// Change name or role, switch an account on or off, or set a new password.
router.patch('/users/:id', manage, wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Account not found' });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'Account not found' });
  const { name, role, active, password } = req.body || {};
  const isSelf = user._id.equals(req.user._id);

  if (role !== undefined && !ROLES.includes(role)) return res.status(400).json({ error: 'Pick a role' });
  const losingManager = user.role === 'manager' && user.active
    && ((role !== undefined && role !== 'manager') || active === false);
  if (losingManager) {
    if (isSelf) return res.status(400).json({ error: "You can't remove your own manager access" });
    const otherManagers = await User.countDocuments({ role: 'manager', active: true, _id: { $ne: user._id } });
    if (otherManagers === 0) return res.status(400).json({ error: 'There must always be at least one active manager' });
  }

  let signOut = false;
  if (name !== undefined && !String(name).trim()) return res.status(400).json({ error: 'Enter their full name' });
  if (name !== undefined) user.name = name;
  if (role !== undefined) user.role = role;
  if (active !== undefined) {
    user.active = Boolean(active);
    if (!user.active) signOut = true;
  }
  if (password !== undefined) {
    const problem = passwordProblem(password);
    if (problem) return res.status(400).json({ error: problem });
    user.passwordHash = await hashPassword(password);
    user.mustChangePassword = !isSelf;
    signOut = true;
  }
  await user.save();
  if (signOut) await endAllSessions(user._id, isSelf ? req.sessionToken : undefined);
  res.json(user.toPublic());
}));

export default router;
