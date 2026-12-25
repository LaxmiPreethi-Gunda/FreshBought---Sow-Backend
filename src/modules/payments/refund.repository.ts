import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';

export interface RefundRow {
  refund_id: string;
  payment_id: string;
  order_id: string;
  provider_refund_id: string | null;
  refund_amount: string;
  refund_reason: string | null;
  refund_status: string;
  idempotency_key: string;
}

@Injectable()
export class RefundRepository {
  constructor(private readonly db: DatabaseService) {}

  async createRefund(
    paymentId: string,
    orderId: string,
    amount: number,
    reason: string | null,
    idempotencyKey: string,
  ) {
    return this.db.query(
      `
      INSERT INTO refunds (
        payment_id,
        order_id,
        refund_amount,
        refund_reason,
        refund_status,
        idempotency_key
      )
      VALUES ($1, $2, $3, $4, 'pending', $5)
      RETURNING refund_id, payment_id, order_id, provider_refund_id,
        refund_amount, refund_reason, refund_status, idempotency_key, created_at
      `,
      [paymentId, orderId, amount, reason, idempotencyKey],
    );
  }

  async findByPaymentId(paymentId: string) {
    return this.db.query<RefundRow>(
      `
      SELECT refund_id, payment_id, order_id, provider_refund_id,
        refund_amount, refund_reason, refund_status, idempotency_key,
        created_at, processed_at
      FROM refunds
      WHERE payment_id = $1
      ORDER BY created_at DESC
      `,
      [paymentId],
    );
  }

  async findByIdempotencyKey(idempotencyKey: string) {
    return this.db.query<RefundRow>(
      `
      SELECT refund_id, payment_id, order_id, provider_refund_id,
        refund_amount, refund_reason, refund_status, idempotency_key,
        created_at, processed_at
      FROM refunds
      WHERE idempotency_key = $1
      `,
      [idempotencyKey],
    );
  }

  async updateRefundStatus(
    refundId: string,
    status: string,
    providerRefundId: string | null,
  ) {
    return this.db.query(
      `
      UPDATE refunds
      SET refund_status = $1,
          provider_refund_id = COALESCE($2, provider_refund_id),
          processed_at = CASE WHEN $1 IN ('completed', 'failed', 'cancelled')
            THEN CURRENT_TIMESTAMP ELSE processed_at END,
          updated_at = CURRENT_TIMESTAMP
      WHERE refund_id = $3
      RETURNING refund_id, refund_status, provider_refund_id, processed_at
      `,
      [status, providerRefundId, refundId],
    );
  }

  async findRefundByPaymentAndProviderRefundId(
    paymentId: string,
    providerRefundId: string,
  ) {
    return this.db.query<RefundRow>(
      `
      SELECT refund_id, payment_id, order_id, provider_refund_id,
        refund_amount, refund_reason, refund_status, idempotency_key,
        created_at, processed_at
      FROM refunds
      WHERE payment_id = $1 AND provider_refund_id = $2
      `,
      [paymentId, providerRefundId],
    );
  }
}
