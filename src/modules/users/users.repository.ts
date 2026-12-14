import { Injectable } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../../database/database.service.js';

@Injectable()
export class UsersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll() {
    const [rows] = await this.db.pool.execute<RowDataPacket[]>('SELECT * FROM users');
    return rows;
  }

  async findById(id: number) {
    const [rows] = await this.db.pool.execute<RowDataPacket[]>(
      'SELECT * FROM users WHERE id = ?',
      [id],
    );
    return rows[0];
  }

  async create(data: { email: string; name: string }) {
    const [result] = await this.db.pool.execute<ResultSetHeader>(
      'INSERT INTO users (email, name) VALUES (?, ?)',
      [data.email, data.name],
    );
    return { id: result.insertId, ...data };
  }
}