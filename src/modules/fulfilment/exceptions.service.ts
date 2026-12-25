import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../lib/audit.service.js';
import { mapDbError } from '../../lib/pg-errors.js';
import { DatabaseService } from '../../database/database.service.js';
import { RaiseExceptionDto } from './dto/fulfilment.dto.js';

@Injectable()
export class ExceptionsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list(status?: string) {
    const r = await this.db.query(
      `SELECT e.exception_id AS id, e.exception_type AS type, e.description, e.status,
              e.created_at AS "createdAt", e.order_id AS "orderId", o.order_number AS "orderNumber",
              e.order_item_id AS "orderItemId"
       FROM order_exceptions e JOIN orders o ON o.order_id = e.order_id
       WHERE ($1::text IS NULL OR e.status = $1::text)
       ORDER BY e.created_at DESC LIMIT 200`,
      [status ?? null],
    );
    return r.rows;
  }

  async raise(orderId: string, dto: RaiseExceptionDto, actorId: string) {
    try {
      const r = await this.db.query(
        `INSERT INTO order_exceptions (order_id, order_item_id, exception_type, description, raised_by)
         VALUES ($1,$2,$3,$4,$5) RETURNING exception_id AS id, status`,
        [
          orderId,
          dto.orderItemId ?? null,
          dto.exceptionType,
          dto.description ?? null,
          actorId,
        ],
      );
      await this.audit.log({
        actorUserId: actorId,
        action: 'order_exception.raise',
        entityType: 'order',
        entityId: orderId,
        newValues: dto,
      });
      return r.rows[0];
    } catch (error) {
      mapDbError(error);
    }
  }

  async resolve(id: string, actorId: string) {
    const r = await this.db.query(
      `UPDATE order_exceptions SET status = 'resolved', resolved_by = $2, resolved_at = NOW()
       WHERE exception_id = $1 RETURNING exception_id AS id, status`,
      [id, actorId],
    );
    if (!r.rows.length) throw new NotFoundException('Exception not found');
    await this.audit.log({
      actorUserId: actorId,
      action: 'order_exception.resolve',
      entityType: 'order_exception',
      entityId: id,
    });
    return r.rows[0];
  }
}
