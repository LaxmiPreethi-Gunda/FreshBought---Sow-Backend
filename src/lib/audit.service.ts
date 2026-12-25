import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { PoolClient } from 'pg';

export interface AuditEntry {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  async log(entry: AuditEntry, client?: PoolClient): Promise<void> {
    const sql = `INSERT INTO audits (actor_user_id, action, entity_type, entity_id, old_values, new_values)
                 VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`;
    const params = [
      entry.actorUserId ?? null,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      entry.oldValues == null ? null : JSON.stringify(entry.oldValues),
      entry.newValues == null ? null : JSON.stringify(entry.newValues),
    ];
    if (client) {
      await client.query(sql, params);
    } else {
      await this.db.query(sql, params);
    }
  }
}
