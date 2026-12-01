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
  manager: 'Everything: visits, payments, expenses, cash drawings, salaries, reports, correcting any record and managing staff accounts.',
  receptionist: "Records visits, payments, medical aid claims and expenses. Can only correct their own entries on the same day. Doesn't see salaries or reports.",
  doctor: 'Views the day register: patients, visits and payments. Does not enter money or see expenses.',
};

export const can = (user, permission) => Boolean(user?.permissions?.includes(permission));
