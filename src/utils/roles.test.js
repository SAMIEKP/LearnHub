import { hasRole } from './roles';

test('matches role names without case sensitivity and rejects missing roles', () => {
  expect(hasRole({ role: 'Teacher' }, 'Teacher')).toBe(true);
  expect(hasRole({ role: 'teacher' }, 'Teacher', 'Admin')).toBe(true);
  expect(hasRole({ role: 'Student' }, 'Teacher', 'Admin')).toBe(false);
  expect(hasRole(null, 'Admin')).toBe(false);
});
