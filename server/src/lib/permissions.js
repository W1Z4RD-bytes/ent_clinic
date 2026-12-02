// What each staff role is allowed to do. The server checks these on every
// staff request; the staff page uses the same list to show or hide screens.
export const ROLES = ['manager', 'receptionist', 'doctor'];

export const ROLE_LABELS = {
  manager: 'Manager',
  receptionist: 'Receptionist',
  doctor: 'Doctor',
};

const PERMISSIONS = {
  manager: [
    'requests.view', 'users.manage', 'content.edit',
    'register.view', 'visits.record', 'payments.record',
    'surgery.view', 'surgery.open', 'owing.view',
    'expenses.view', 'expenses.record', 'drawings.record', 'salaries.manage',
    'records.change', 'reports.view', 'reports.finance', 'waivers.give',
  ],
  receptionist: [
    'requests.view',
    'register.view', 'visits.record', 'payments.record',
    'surgery.view', 'surgery.open', 'owing.view',
    'expenses.view', 'expenses.record',
  ],
  doctor: ['requests.view', 'register.view', 'surgery.view', 'surgery.open', 'owing.view', 'reports.view'],
};

export function permissionsFor(role) {
  return PERMISSIONS[role] || [];
}

export function can(user, permission) {
  return Boolean(user) && permissionsFor(user.role).includes(permission);
}

// Managers can correct or remove any record. Other staff can only correct
// or remove what they entered themselves, on the same day.
export function canChange(user, doc, today) {
  if (can(user, 'records.change')) return true;
  return Boolean(doc?.createdBy) && String(doc.createdBy) === String(user._id)
    && doc.createdAt && dayOf(doc.createdAt) === today;
}

// The clinic's calendar day (Harare time) as YYYY-MM-DD.
export const CLINIC_TZ = globalThis.process?.env?.CLINIC_TZ || 'Africa/Harare';
export function dayOf(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(date));
}
