import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import type { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import type { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const password = bcrypt.hashSync('password123', 4);
  const member = {
    id: 'u1',
    orgId: 'o1',
    email: 'a@b.co',
    name: 'A',
    role: Role.STAFF,
    isActive: true,
    password,
    organization: { status: 'active' },
  } as User;

  const serviceFor = (user: User | null) =>
    new AuthService(
      {
        findByEmailWithPassword: () => Promise.resolve(user),
      } as never as UsersService,
      new JwtService({ secret: 'test' }),
      {} as never,
      {} as never,
    );

  it('accepts the right password', async () => {
    const user = await serviceFor(member).validateUser('a@b.co', 'password123');
    expect(user.id).toBe('u1');
  });

  it.each([
    ['an unknown email', null, 'password123', 'Invalid credentials'],
    ['a wrong password', member, 'nope', 'Invalid credentials'],
    [
      'a disabled user',
      { ...member, isActive: false },
      'password123',
      'User is disabled',
    ],
    [
      'a suspended organization',
      { ...member, organization: { status: 'suspended' } },
      'password123',
      'Your organization is suspended',
    ],
  ])('refuses %s', async (_case, user, pass, message) => {
    await expect(
      serviceFor(user as User | null).validateUser('a@b.co', pass),
    ).rejects.toThrow(message);
  });

  it('returns a token and the user without the password', async () => {
    const result = await serviceFor(member).login(member);
    expect(result.accessToken).toBeTruthy();
    expect(result.user).toEqual({
      id: 'u1',
      orgId: 'o1',
      email: 'a@b.co',
      name: 'A',
      role: Role.STAFF,
    });
  });
});
