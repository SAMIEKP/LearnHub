export const USER_ROLES = Object.freeze({
  ADMIN: 'Admin',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
});

export function hasRole(user, ...allowedRoles) {
  const role = typeof user?.role === 'string' ? user.role.toLowerCase() : '';
  return allowedRoles.some((allowedRole) => allowedRole.toLowerCase() === role);
}
