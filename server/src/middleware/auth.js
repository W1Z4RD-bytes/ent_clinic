import Session from '../models/Session.js';
import User from '../models/User.js';
import { hashToken } from '../lib/sessions.js';
import { can } from '../lib/permissions.js';

export function readToken(req) {
  const header = req.get('authorization') || '';
  const m = header.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

// Looks up the signed-in staff member, if any, and puts it on req.user.
export async function loadUser(req) {
  const token = readToken(req);
  if (!token) return null;
  const session = await Session.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } }).lean();
  if (!session) return null;
  const user = await User.findById(session.user);
  if (!user || !user.active) return null;
  req.user = user;
  req.sessionToken = token;
  return user;
}

// requireStaff() lets in any signed-in staff member.
// requireStaff('users.manage') also checks the role has that permission.
export function requireStaff(...permissions) {
  return async (req, res, next) => {
    try {
      const user = await loadUser(req);
      if (!user) return res.status(401).json({ error: 'Please sign in' });
      if (!permissions.every((p) => can(user, p))) {
        return res.status(403).json({ error: "Your account doesn't have access to this" });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
