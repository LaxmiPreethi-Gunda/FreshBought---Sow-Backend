import { BadRequestException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import { UpdateProfile } from './users.schemas.js';

type UserStatus = 'active' | 'inactive' | 'suspended';

export interface User {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: UserStatus | null;
  avatar_url: string | null;
  mfa_enabled: boolean | null;
  created_at: Date | null;
  updated_at: Date | null;
}


const userColumns =
  'user_id, full_name, email, phone, status, mfa_enabled, created_at, updated_at';

function mapUser(row: User): User {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    avatar_url: row.avatar_url,
    mfa_enabled: row.mfa_enabled,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

@Injectable()
export class UsersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findById(userId: string): Promise<User | undefined> {
    const result = await this.db.query<User>(
      `SELECT ${userColumns} FROM users WHERE user_id = $1`,
      [userId],
    );
    const row = result.rows[0];
    return row ? mapUser(row) : undefined;
  }

  async updateById(userId:string, body:UpdateProfile){

    const allowed = ["full_name","avatar_url"] as const;

    const fields = allowed.filter((f) => body[f] !== undefined);

    if (fields.length === 0) {
      throw new BadRequestException("At least one feild is required")
}
    const clause = fields.map((f,i) => `"${f}" = $${i+1}`).join(", ")
    const values = fields.map((f) => body[f]);

    const result = await this.db.query(
      `UPDATE users SET ${clause} WHERE id = $${fields.length + 1} RETURNING ${userColumns}`,
      [...values, userId]
    );
    return result;
  }

}
