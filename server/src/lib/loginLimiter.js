// Slows down password guessing: after 8 failed sign-ins for the same username
// or from the same address within 15 minutes, further tries are refused until
// the window passes. Kept in memory, which is fine for a single server.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 8;
const fails = new Map();

function recent(key, now) {
  const list = (fails.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length) fails.set(key, list); else fails.delete(key);
  return list;
}

export function isBlocked(keys, now = Date.now()) {
  return keys.some((k) => recent(k, now).length >= MAX_FAILS);
}

export function recordFailure(keys, now = Date.now()) {
  for (const k of keys) fails.set(k, [...recent(k, now), now]);
}

export function clearFailures(keys) {
  for (const k of keys) fails.delete(k);
}
