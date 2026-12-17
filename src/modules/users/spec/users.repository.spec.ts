import { vi } from 'vitest';
import { DatabaseService } from '../../../database/database.service.js';
import { UsersRepository } from '../users.repository.js';

describe('UsersRepository', () => {
  const query = vi.fn();
  const repository = new UsersRepository({
    query,
  } as unknown as DatabaseService);
  const userRow = {
    id: '690ef8d8-9946-4f82-a89d-d40d19c3a231',
    full_name: 'Sample User',
    email: 'user@example.com',
    phone: null,
    status: 'active',
    avatar_url: null,
    mfa_enabled: false,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
  };
  const expectedUser = {
    id: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    phone: userRow.phone,
    status: userRow.status,
    avatarUrl: userRow.avatar_url,
    mfaEnabled: userRow.mfa_enabled,
    createdAt: userRow.created_at,
    updatedAt: userRow.updated_at,
  };

  beforeEach(() => {
    query.mockReset();
  });

  it('finds users by UUID and maps schema fields to the response shape', async () => {
    query.mockResolvedValue({ rows: [userRow] });

    await expect(repository.findById(userRow.id)).resolves.toEqual(
      expectedUser,
    );
    expect(query).toHaveBeenCalledWith(
      'SELECT id, full_name, email, phone, status, avatar_url, mfa_enabled, created_at, updated_at FROM users WHERE id = $1',
      [userRow.id],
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
      'INSERT INTO users (full_name, email, password_hash, avatar_url)\n       VALUES ($1, $2, $3, $4)\n       RETURNING id, full_name, email, phone, status, avatar_url, mfa_enabled, created_at, updated_at',
      [userRow.full_name, userRow.email, 'stored-hash', null],
    );
  });

  it('updates and deletes users by id and returns mapped records', async () => {
    query.mockResolvedValue({ rows: [userRow] });

    await expect(
      repository.updateById(userRow.id, { full_name: 'Updated User' }),
    ).resolves.toEqual(expectedUser);
    expect(query).toHaveBeenNthCalledWith(
      1,
      'UPDATE users SET "full_name" = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING id, full_name, email, phone, status, avatar_url, mfa_enabled, created_at, updated_at',
      ['Updated User', userRow.id],
    );

    await expect(repository.deleteById(userRow.id)).resolves.toEqual(
      expectedUser,
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      'DELETE FROM users WHERE id = $1 RETURNING id, full_name, email, phone, status, avatar_url, mfa_enabled, created_at, updated_at',
      [userRow.id],
    );
  });
});
