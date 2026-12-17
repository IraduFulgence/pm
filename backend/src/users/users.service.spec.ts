import type { AuthUser } from '../common/auth-user.js';
import type { User } from './entities/user.entity.js';
import { Role } from './enums/role.enum.js';
import { toUser } from './users.service.js';

describe('toUser', () => {
  const user = {
    id: 'u1',
    email: 'a@b.co',
    phone: '123',
    password: 'hash',
    role: Role.STAFF,
  } as User;
  const viewer = (role: Role, userId = 'other') =>
    ({ role, userId }) as AuthUser;

  it('never includes the password', () => {
    expect(toUser(user, viewer(Role.ADMIN))).not.toHaveProperty('password');
  });

  it('shows contact details to managers and the person, not to other staff', () => {
    expect(toUser(user, viewer(Role.PROJECT_MANAGER))).toHaveProperty('email');
    expect(toUser(user, viewer(Role.STAFF, 'u1'))).toHaveProperty('email');
    expect(toUser(user, viewer(Role.STAFF))).not.toHaveProperty('email');
  });
});
