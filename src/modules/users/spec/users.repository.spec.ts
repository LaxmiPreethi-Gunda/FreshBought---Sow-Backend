import { vi } from 'vitest';
import { DatabaseService } from '../../../database/database.service.js';
import { UsersRepository } from '../users.repository.js';

describe('UsersRepository', () => {
  const query = vi.fn();
  const repository = new UsersRepository({
    query,
  } as unknown as DatabaseService);
  const userRow = {
    user_id: '690ef8d8-9946-4f82-a89d-d40d19c3a231',
    full_name: 'Sample User',
    email: 'user@example.com',
    phone: null,
    status: 'active',
    mfa_enabled: false,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
  };
  const expectedUser = {
    id: userRow.user_id,
    fullName: userRow.full_name,
    email: userRow.email,
    phone: userRow.phone,
    status: userRow.status,
    mfaEnabled: userRow.mfa_enabled,
    createdAt: userRow.created_at,
    updatedAt: userRow.updated_at,
  };

  beforeEach(() => {
    query.mockReset();
  });

  it('finds users by UUID and maps schema fields to the response shape', async () => {
    query.mockResolvedValue({ rows: [userRow] });

    await expect(repository.findById(userRow.user_id)).resolves.toEqual(
      expectedUser,
    );
    expect(query).toHaveBeenCalledWith(
      'SELECT user_id, full_name, email, phone, status, mfa_enabled, created_at, updated_at FROM users WHERE user_id = $1',
      [userRow.user_id],
    );
  });

  it('inserts schema fields and never returns the password hash', async () => {
    query.mockResolvedValue({ rows: [userRow] });

    await expect(
      repository.create({
        email: userRow.email,
        fullName: userRow.full_name,
        passwordHash: 'stored-hash',
      }),
    ).resolves.toEqual(expectedUser);
    expect(query).toHaveBeenCalledWith(
      'INSERT INTO users (full_name, email, password_hash)\n       VALUES ($1, $2, $3)\n       RETURNING user_id, full_name, email, phone, status, mfa_enabled, created_at, updated_at',
      [userRow.full_name, userRow.email, 'stored-hash'],
    );
  });
});
