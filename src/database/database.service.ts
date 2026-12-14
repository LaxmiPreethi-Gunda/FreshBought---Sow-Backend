import 'dotenv/config';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import mysql from 'mysql2/promise';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly pool = mysql.createPool(process.env.DATABASE_URL!);

  async onModuleDestroy() {
    await this.pool.end();
  }
}