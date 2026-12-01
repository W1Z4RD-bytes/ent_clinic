import crypto from 'node:crypto';
import Session from '../models/Session.js';

// A session lasts one working day; staff sign in again the next morning.
export const SESSION_HOURS = 12;

export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await Session.create({
    tokenHash: hashToken(token),
    user: userId,
    expiresAt: new Date(Date.now() + SESSION_HOURS * 3600 * 1000),
  });
  return token;
}

export function endSession(token) {
  return Session.deleteOne({ tokenHash: hashToken(token) });
}

// Signs a staff member out everywhere (optionally keeping the current session).
export function endAllSessions(userId, exceptToken) {
  const filter = { user: userId };
  if (exceptToken) filter.tokenHash = { $ne: hashToken(exceptToken) };
  return Session.deleteMany(filter);
}
