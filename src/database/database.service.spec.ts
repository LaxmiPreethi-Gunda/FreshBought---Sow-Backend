import { Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { vi } from 'vitest';
import { DatabaseService } from './database.service.js';

describe('DatabaseService', () => {
  let database: DatabaseService;
  let logError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    database = new DatabaseService();
    logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await database.pool.end();
  });

  it('logs and rethrows query errors', async () => {
    const error = new Error('Database unavailable');
    vi.spyOn(database.pool, 'query').mockRejectedValue(error);

    await expect(database.query('SELECT 1')).rejects.toBe(error);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('PostgreSQL query failed'),
    );
  });

  it('logs errors emitted by idle pool clients', () => {
    const error = new Error('Idle client disconnected');

    database.pool.emit('error', error, {} as PoolClient);

    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('Unexpected error from idle PostgreSQL client'),
    );
  });

  it('logs and rethrows pool shutdown errors', async () => {
    const error = new Error('Pool shutdown failed');
    vi.spyOn(database.pool, 'end').mockRejectedValue(error);

    await expect(database.onModuleDestroy()).rejects.toBe(error);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('Failed to close PostgreSQL connection pool'),
    );
  });
});
