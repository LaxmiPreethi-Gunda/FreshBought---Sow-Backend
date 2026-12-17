import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import type { UpdateProfile } from './users.schemas.js';

type UserStatus = 'active' | 'inactive' | 'suspended';

interface UserRow extends QueryResultRow {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: UserStatus | null;
  avatar_url: string | null;
  mfa_enabled: boolean | null;
  created_at: Date | null;
  updated_at: Date | null;
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: UserStatus | null;
  avatarUrl: string | null;
  mfaEnabled: boolean | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CreateUserRecord {
  fullName: string;
  email: string;
  passwordHash: string;
  avatarUrl?: string;
}

const userColumns =
  'user_id, full_name, email, phone, status, avatar_url, mfa_enabled, created_at, updated_at';

function mapUser(row: UserRow): User {
  return {
    id: row.user_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    avatarUrl: row.avatar_url,
    mfaEnabled: row.mfa_enabled,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

@Injectable()
export class UsersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findById(userId: string): Promise<User | undefined> {
    const result = await this.db.query<UserRow>(
      `SELECT ${userColumns} FROM users WHERE user_id = $1`,
      [userId],
    );
    const row = result.rows[0];
    return row ? mapUser(row) : undefined;
  }

  async create(user: CreateUserRecord): Promise<User> {
    const result = await this.db.query<UserRow>(
      `INSERT INTO users (full_name, email, password_hash, avatar_url)
       VALUES ($1, $2, $3, $4)
       RETURNING ${userColumns}`,
      [user.fullName, user.email, user.passwordHash, user.avatarUrl ?? null],
    );
    const row = result.rows[0];
    if (!row) {
      throw new InternalServerErrorException('Failed to create user');
    }
    return mapUser(row);
  }

  async updateById(userId: string, body: UpdateProfile): Promise<User> {
    const allowed = ['full_name', 'avatar_url'] as const;
    const fields = allowed.filter((field) => body[field] !== undefined);
    if (fields.length === 0) {
      throw new BadRequestException('At least one field is required');
    }

    const assignments = fields
      .map((field, index) => `"${field}" = $${index + 1}`)
      .join(', ');
    const values = fields.map((field) => body[field]);
    const result = await this.db.query<UserRow>(
      `UPDATE users SET ${assignments}, updated_at = CURRENT_TIMESTAMP WHERE user_id = $${fields.length + 1} RETURNING ${userColumns}`,
      [...values, userId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('User not found');
    }
    return mapUser(row);
  }

  async deleteById(userId: string): Promise<User> {
    const result = await this.db.query<UserRow>(
      `DELETE FROM users WHERE user_id = $1 RETURNING ${userColumns}`,
      [userId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('User not found');
    }
    return mapUser(row);
  }
}
