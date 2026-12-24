import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import type { WorkerStaffRole } from './worker-staff.schemas.js';

interface WorkerStaffRow extends QueryResultRow {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  status: string | null;
  roles: Array<'admin' | 'staff' | 'driver'>;
  created_at: Date | null;
}

export interface WorkerStaffMember {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  status: string | null;
  roles: Array<'admin' | 'staff' | 'driver'>;
  created_at: Date | null;
}

function mapMember(row: WorkerStaffRow): WorkerStaffMember {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    avatar_url: row.avatar_url,
    status: row.status,
    roles: row.roles,
    created_at: row.created_at,
  };
}

@Injectable()
export class WorkerStaffRepository {
  constructor(private readonly db: DatabaseService) {}

  async list(): Promise<WorkerStaffMember[]> {
    const result = await this.db.query<WorkerStaffRow>(`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.avatar_url,
        u.status,
        ARRAY_AGG(DISTINCT r.role_name ORDER BY r.role_name)::text[] AS roles,
        u.created_at
      FROM users u
      JOIN user_roles ur ON ur.user_id = u.id
      JOIN roles r ON r.role_id = ur.role_id
      WHERE r.role_name IN ('admin', 'staff', 'driver')
      GROUP BY u.id, u.full_name, u.email, u.avatar_url, u.status, u.created_at
      ORDER BY
        CASE WHEN BOOL_OR(r.role_name = 'admin') THEN 0 ELSE 1 END,
        LOWER(u.full_name),
        LOWER(u.email)
    `);
    return result.rows.map(mapMember);
  }

  async setRole(userId: string, role: WorkerStaffRole) {
    return this.db.withTransaction(async (client) => {
      const user = await client.query<{ id: string } & QueryResultRow>(
        'SELECT id FROM users WHERE id = $1 FOR UPDATE',
        [userId],
      );
      if (!user.rows[0]) throw new NotFoundException('Team member not found');

      const roles = await client.query<{ role_name: string } & QueryResultRow>(
        `SELECT r.role_name
         FROM user_roles ur
         JOIN roles r ON r.role_id = ur.role_id
         WHERE ur.user_id = $1`,
        [userId],
      );
      const currentRoles = roles.rows.map((row) => row.role_name);
      if (currentRoles.includes('admin')) {
        throw new BadRequestException(
          'Admin access is managed through SQL and cannot be changed here.',
        );
      }
      if (!currentRoles.some((name) => name === 'staff' || name === 'driver')) {
        throw new NotFoundException('Worker role not found');
      }

      await client.query(
        `DELETE FROM user_roles
         WHERE user_id = $1
           AND role_id IN (SELECT role_id FROM roles WHERE role_name IN ('staff', 'driver'))`,
        [userId],
      );
      await client.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1, role_id FROM roles WHERE role_name = $2
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [userId, role],
      );
      return { success: true, user_id: userId, role };
    });
  }

  async removeWorkerAccess(userId: string) {
    return this.db.withTransaction(async (client) => {
      const user = await client.query<{ id: string } & QueryResultRow>(
        'SELECT id FROM users WHERE id = $1 FOR UPDATE',
        [userId],
      );
      if (!user.rows[0]) throw new NotFoundException('Team member not found');

      const roles = await client.query<{ role_name: string } & QueryResultRow>(
        `SELECT r.role_name
         FROM user_roles ur
         JOIN roles r ON r.role_id = ur.role_id
         WHERE ur.user_id = $1`,
        [userId],
      );
      const currentRoles = roles.rows.map((row) => row.role_name);
      if (currentRoles.includes('admin')) {
        throw new BadRequestException(
          'Admin access is managed through SQL and cannot be removed here.',
        );
      }
      if (!currentRoles.some((name) => name === 'staff' || name === 'driver')) {
        throw new NotFoundException('Worker role not found');
      }

      await client.query(
        `DELETE FROM user_roles
         WHERE user_id = $1
           AND role_id IN (SELECT role_id FROM roles WHERE role_name IN ('staff', 'driver'))`,
        [userId],
      );
      return { success: true, user_id: userId };
    });
  }
}
