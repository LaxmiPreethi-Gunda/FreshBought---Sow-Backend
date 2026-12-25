import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { AuditService } from '../../lib/audit.service.js';
import { DatabaseService } from '../../database/database.service.js';
import { OrderStatus } from './dto/fulfilment.dto.js';

const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  draft: ['payment_pending', 'cancelled'],
  payment_pending: ['placed', 'cancelled'],
  placed: ['accepted', 'cancelled'],
  accepted: ['picking', 'cancelled'],
  picking: ['preparing', 'weighed', 'cancelled'],
  preparing: ['weighed', 'cancelled'],
  weighed: ['packed', 'cancelled'],
  packed: ['ready_for_dispatch'],
  ready_for_dispatch: ['out_for_delivery'],
  out_for_delivery: ['delivered', 'delivery_failed'],
  delivery_failed: ['ready_for_dispatch', 'cancelled', 'refunded'],
  delivered: ['refunded', 'partially_refunded'],
  partially_fulfilled: ['delivered', 'partially_refunded', 'refunded'],
  cancelled: ['refunded', 'partially_refunded'],
  partially_refunded: ['refunded'],
  refunded: [],
};

export interface LockedOrder {
  order_id: string;
  order_number: string;
  user_id: string;
  order_status: OrderStatus;
  slot_id: string | null;
  delivery_fee: number;
  authorization_ceiling: number | null;
}

@Injectable()
export class OrderStateService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async lockOrder(client: PoolClient, orderId: string): Promise<LockedOrder> {
    const r = await client.query(
      `SELECT order_id, order_number, user_id, order_status, slot_id, delivery_fee, authorization_ceiling
       FROM orders WHERE order_id = $1 FOR UPDATE`,
      [orderId],
    );
    const order = r.rows[0] as LockedOrder | undefined;
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  canMove(from: OrderStatus, to: OrderStatus): boolean {
    return (ALLOWED[from] ?? []).includes(to);
  }

  async transition(
    client: PoolClient,
    orderId: string,
    to: OrderStatus,
    actorId: string | null,
    note?: string,
  ): Promise<OrderStatus> {
    const order = await this.lockOrder(client, orderId);
    const from = order.order_status;
    if (!this.canMove(from, to)) {
      throw new ConflictException(
        `An order that is "${from}" cannot change to "${to}"`,
      );
    }
    await client.query(
      `UPDATE orders SET order_status = $2 WHERE order_id = $1`,
      [orderId, to],
    );
    await client.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, note) VALUES ($1,$2,$3,$4,$5)`,
      [orderId, from, to, actorId, note ?? null],
    );
    await this.audit.log(
      {
        actorUserId: actorId,
        action: 'order.status',
        entityType: 'order',
        entityId: orderId,
        oldValues: { status: from },
        newValues: { status: to, note },
      },
      client,
    );
    return from;
  }
}
