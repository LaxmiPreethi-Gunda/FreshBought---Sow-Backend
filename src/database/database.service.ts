import 'dotenv/config';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  Pool,
  PoolClient,
  type QueryConfigValues,
  type QueryResult,
  type QueryResultRow,
} from 'pg';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  readonly pool: Pool;

  constructor() {
    this.pool = new Pool({ connectionString: process.env.DB_URL });
    this.pool.on('error', (error) => {
      this.logError('Unexpected error from idle PostgreSQL client', error);
    });
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: QueryConfigValues<unknown[]>,
  ): Promise<QueryResult<T>> {
    try {
      return await this.pool.query<T, unknown[]>(text, values);
    } catch (error) {
      this.logError('PostgreSQL query failed', error);
      throw error;
    }
  }

    async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    try {
      await this.pool.end();
    } catch (error) {
      this.logError('Failed to close PostgreSQL connection pool', error);
      throw error;
    }
  }

  private logError(message: string, error: unknown) {
    const details =
      error instanceof Error ? (error.stack ?? error.message) : String(error);
    this.logger.error(`${message}: ${details}`);
  }
}
