// What each staff role is allowed to do. The server checks these on every
// staff request; the staff page uses the same list to show or hide screens.
// Later features (patient register, surgery accounts, expenses, reports) add
// their permissions here.
export const ROLES = ['manager', 'receptionist', 'doctor'];

export const ROLE_LABELS = {
  manager: 'Manager',
  receptionist: 'Receptionist',
  doctor: 'Doctor',
};

const PERMISSIONS = {
  manager: ['requests.view', 'users.manage', 'content.edit'],
  receptionist: ['requests.view'],
  doctor: ['requests.view'],
};

export function permissionsFor(role) {
  return PERMISSIONS[role] || [];
}

export function can(user, permission) {
  return Boolean(user) && permissionsFor(user.role).includes(permission);
}
