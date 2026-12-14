import { vi } from 'vitest';
import { DatabaseService } from '../../database/database.service.js';
import { UsersRepository } from './users.repository.js';

describe('UsersRepository', () => {
  const query = vi.fn();
  const repository = new UsersRepository({
    query,
  } as unknown as DatabaseService);

  beforeEach(() => {
    query.mockReset();
  });

  it('uses PostgreSQL parameters to find a user by ID', async () => {
    const user = { id: 7, email: 'user@example.com', name: 'User' };
    query.mockResolvedValue({ rows: [user] });

    await expect(repository.findById(7)).resolves.toEqual(user);
    expect(query).toHaveBeenCalledWith(
      'SELECT * FROM users WHERE id = $1',
      [7],
    );
  });

  it('returns the inserted user from PostgreSQL', async () => {
    const user = { id: 7, email: 'user@example.com', name: 'User' };
    query.mockResolvedValue({ rows: [user] });

    await expect(
      repository.create({ email: user.email, name: user.name }),
    ).resolves.toEqual(user);
    expect(query).toHaveBeenCalledWith(
      'INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id, email, name',
      [user.email, user.name],
    );
  });
});
