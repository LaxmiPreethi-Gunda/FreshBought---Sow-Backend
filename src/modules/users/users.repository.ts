import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';

export interface User {
  id: number;
  email: string;
  name: string;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll() {
    const result = await this.db.query<User>('SELECT * FROM users');
    return result.rows;
  }

  async findById(id: number): Promise<User | undefined> {
    const result = await this.db.query<User>(
      'SELECT * FROM users WHERE id = $1',
      [id],
    );
    return result.rows[0];
  }

  async create(data: { email: string; name: string }): Promise<User> {
    const result = await this.db.query<User>(
      'INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id, email, name',
      [data.email, data.name],
    );
    const user = result.rows[0];
    if (!user) throw new Error('User insert did not return a row');
    return user;
  }
}
