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

      if (
        !['pending', 'ready_for_payment', 'payment_pending'].includes(
          orderResult.rows[0].order_status,
        )
      ) {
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

  async getPaymentById(paymentId: string, userId: string) {
    return this.db.query(
      `
      SELECT payment_id, order_id, user_id, payment_provider,
        provider_payment_id, payment_status, authorized_amount,
        captured_amount, refunded_amount, currency, idempotency_key
      FROM payments
      WHERE payment_id = $1 AND user_id = $2
      `,
      [paymentId, userId],
    );
  }

  async listPayments(limit: number = 50, offset: number = 0) {
    return this.db.query(
      `
      SELECT p.payment_id, p.order_id, p.user_id, p.payment_provider,
        p.provider_payment_id, p.payment_status, p.authorized_amount,
        p.captured_amount, p.refunded_amount, p.currency, p.created_at,
        u.email
      FROM payments p
      JOIN users u ON u.id = p.user_id
      ORDER BY p.created_at DESC
      LIMIT $1 OFFSET $2
      `,
      [limit, offset],
    );
  }

  async markPaymentAttemptCancelled(paymentId: string, reason: string) {
    await this.db.query(
      `
      UPDATE payments
      SET payment_status = 'cancelled',
          failure_reason = $2,
          updated_at = CURRENT_TIMESTAMP
      WHERE payment_id = $1
        AND payment_status = 'pending'
      `,
      [paymentId, reason],
    );
  }

  async captureCheckoutSessionPayment(
    paymentId: string,
    orderId: string,
    userId: string,
    paymentIntentId: string,
    capturedAmount: number,
    currency: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      const orderResult = await client.query(
        `
        SELECT order_id, order_status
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

      const paymentResult = await client.query(
        `
        SELECT payment_id, payment_status, provider_payment_id
        FROM payments
        WHERE payment_id = $1
          AND order_id = $2
          AND user_id = $3
        FOR UPDATE
        `,
        [paymentId, orderId, userId],
      );

      if (paymentResult.rowCount === 0) {
        throw new NotFoundException('Payment not found');
      }

      const payment = paymentResult.rows[0];
      const order = orderResult.rows[0];

      if (
        !['captured', 'partially_refunded', 'refunded'].includes(
          payment.payment_status,
        )
      ) {
        await client.query(
          `
          UPDATE payments
          SET provider_payment_id = $1,
              payment_status = 'captured',
              captured_amount = $2,
              currency = COALESCE($3, currency),
              failure_reason = NULL,
              updated_at = CURRENT_TIMESTAMP
          WHERE payment_id = $4
          `,
          [paymentIntentId, capturedAmount, currency, paymentId],
        );
      }

      let orderStatus = order.order_status as string;
      if (
        ['pending', 'ready_for_payment', 'payment_pending'].includes(
          orderStatus,
        )
      ) {
        await client.query(
          `
          UPDATE orders
          SET order_status = 'confirmed',
              updated_at = CURRENT_TIMESTAMP
          WHERE order_id = $1
          `,
          [orderId],
        );

        await client.query(
          `
          UPDATE reservations
          SET status = 'confirmed',
              expires_at = NULL
          WHERE order_id = $1
            AND status = 'active'
          `,
          [orderId],
        );

        orderStatus = 'confirmed';
      }

      return {
        verified: true,
        paymentStatus: 'captured',
        orderStatus,
        orderId,
        paymentId,
      };
    });
  }
}
