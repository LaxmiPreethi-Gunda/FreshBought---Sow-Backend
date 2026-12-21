import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.service.js';

@Injectable()
export class PaymentRepository {
  constructor(private readonly db: DatabaseService) {}

  async createCheckout(orderId: string, userId: string) {
    const orderResult = await this.db.query(
      `
      SELECT
        order_id,
        user_id,
        order_status,
        total_amount,
        currency
      FROM orders
      WHERE order_id = $1
        AND user_id = $2
      `,
      [orderId, userId],
    );
    return orderResult;
  }
  async getOrCreatePaymentAttempt(
    orderId: string,
    userId: string,
    provider: string,
    amount: number,
    currency: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const orderResult = await client.query(
        `
        SELECT order_status
        FROM orders
        WHERE order_id = $1
          AND user_id = $2
        FOR UPDATE
        `,
        [orderId, userId],
      );

      if (orderResult.rowCount === 0) {
        throw new NotFoundException('Order not found');
      }

      if (orderResult.rows[0].order_status !== 'pending') {
        throw new BadRequestException('Order is not available for checkout');
      }

      const existingPayment = await client.query(
        `
        SELECT
          payment_id,
          idempotency_key,
          stripe_checkout_session_id
        FROM payments
        WHERE order_id = $1
          AND user_id = $2
          AND payment_provider = $3
          AND payment_status = 'pending'
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
        `,
        [orderId, userId, provider],
      );

      if (existingPayment.rowCount !== 0) {
        return existingPayment.rows[0];
      }

      const idempotencyKey = `checkout_${orderId}_${randomUUID()}`;
      const paymentResult = await client.query(
        `
        INSERT INTO payments (
          order_id,
          user_id,
          payment_provider,
          authorized_amount,
          currency,
          payment_status,
          idempotency_key
        )
        VALUES ($1, $2, $3, $4, $5, 'pending', $6)
        RETURNING payment_id, idempotency_key, stripe_checkout_session_id
        `,
        [orderId, userId, provider, amount, currency, idempotencyKey],
      );

      return paymentResult.rows[0];
    });
  }

  async storeSession(session_Id: string, payment_Id: string) {
    await this.db.query(
      `
        UPDATE payments
        SET stripe_checkout_session_id = $1,
            updated_at = CURRENT_TIMESTAMP
        WHERE payment_id = $2
        `,
      [session_Id, payment_Id],
    );
  }
}
