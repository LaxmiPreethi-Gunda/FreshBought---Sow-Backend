import { createUserSchema, userIdSchema } from '../users.schemas.js';

describe('users schemas', () => {
  it('normalizes valid user creation input', () => {
    expect(
      createUserSchema.parse({
        full_name: ' Sample User ',
        email: ' USER@example.com ',
        password: 'a-secure-password',
      }),
    ).toEqual({
      full_name: 'Sample User',
      email: 'user@example.com',
      password: 'a-secure-password',
    });
  });

  it('rejects short passwords and non-UUID user IDs', () => {
    expect(
      createUserSchema.safeParse({
        full_name: 'Sample User',
        email: 'user@example.com',
        password: 'short',
      }).success,
    ).toBe(false);
    expect(userIdSchema.safeParse('42').success).toBe(false);
  });
});
