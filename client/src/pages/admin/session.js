import { api } from '../../api.js';

// The sign-in token lives in sessionStorage, so closing the browser tab signs
// the staff member out. That matters on a shared reception computer.
const TOKEN_STORE = 'ent-staff-token';

export function readToken() {
  try { return sessionStorage.getItem(TOKEN_STORE) || ''; } catch { return ''; }
}

export function saveToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_STORE, token);
    else sessionStorage.removeItem(TOKEN_STORE);
  } catch { /* private mode: stays signed in until refresh */ }
}

// Calls the API as the signed-in staff member.
export function staffApi(path, { body, ...opts } = {}) {
  const token = readToken();
  return api(path, {
    ...opts,
    ...(body !== undefined && { body: JSON.stringify(body) }),
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...opts.headers },
  });
}

export const ROLE_LABELS = { manager: 'Manager', receptionist: 'Receptionist', doctor: 'Doctor' };

export const ROLE_HELP = {
  manager: 'Everything, including reports, deleting records and managing staff accounts.',
  receptionist: 'Records visits and payments, sees the day list and who owes. No reports or deleting.',
  doctor: 'Views patients, visits, surgeries and reports, and opens surgery accounts. No money entry.',
};

export const can = (user, permission) => Boolean(user?.permissions?.includes(permission));
