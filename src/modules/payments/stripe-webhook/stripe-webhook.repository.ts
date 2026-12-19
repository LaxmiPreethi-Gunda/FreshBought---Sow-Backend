import { BadRequestException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../database/database.service.js';
import { Stripe } from 'stripe';

@Injectable()
export class StripeWebhookRepository {
  constructor(private readonly db: DatabaseService) {}

  async webhookTransaction(
    event: Stripe.Event,
    session: Stripe.Checkout.Session,
    paymentId: string,
    orderId: string,
    paymentIntentId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const eventResult = await client.query(
        `
      INSERT INTO webhook_events (
        payment_provider,
        provider_event_id,
        event_type,
        related_payment_id,
        payload,
        processing_status
      )
      VALUES ($1, $2, $3, $4, $5::jsonb, 'processing')
      ON CONFLICT (payment_provider, provider_event_id)
      DO NOTHING
      RETURNING webhook_event_id
      `,
        ['stripe', event.id, event.type, paymentId, JSON.stringify(event)],
      );

      if (eventResult.rowCount === 0) {
        return { received: true, duplicate: true };
      }

      const result = await client.query(
        `
      SELECT
        p.payment_id,
        p.order_id,
        p.payment_status,
        p.provider_payment_id,
        p.stripe_checkout_session_id,
        p.currency,
        o.total_amount,
        o.currency AS order_currency,
        o.order_status
      FROM payments p
      JOIN orders o ON o.order_id = p.order_id
      WHERE p.payment_id = $1
        AND p.order_id = $2
        AND p.payment_provider = 'stripe'
      FOR UPDATE OF p, o
      `,
        [paymentId, orderId],
      );

      if (result.rowCount === 0) {
        throw new BadRequestException('Payment or order not found');
      }

      const payment = result.rows[0];

      if (payment.stripe_checkout_session_id !== session.id) {
        throw new BadRequestException(
          'Checkout Session does not match payment',
        );
      }

      const expectedAmount = Math.round(Number(payment.total_amount) * 100);

      if (
        session.amount_total !== expectedAmount ||
        session.currency?.toUpperCase() !==
          payment.order_currency.toUpperCase() ||
        payment.currency.toUpperCase() !== payment.order_currency.toUpperCase()
      ) {
        throw new BadRequestException('Payment amount or currency mismatch');
      }

      if (
        !['pending', 'authorized', 'captured'].includes(payment.payment_status)
      ) {
        throw new BadRequestException(
          `Cannot capture payment with status: ${payment.payment_status}`,
        );
      }

      if (
        payment.payment_status === 'captured' &&
        payment.provider_payment_id !== paymentIntentId
      ) {
        throw new BadRequestException(
          'Payment is already associated with another PaymentIntent',
        );
      }

      if (payment.payment_status !== 'captured') {
        await client.query(
          `
        UPDATE payments
        SET
          provider_payment_id = $1,
          payment_status = 'captured',
          captured_amount = $2,
          updated_at = CURRENT_TIMESTAMP
        WHERE payment_id = $3
        `,
          [paymentIntentId, Number(payment.total_amount), paymentId],
        );
      }

      if (payment.order_status === 'pending') {
        await client.query(
          `
        UPDATE orders
        SET
          order_status = 'confirmed',
          updated_at = CURRENT_TIMESTAMP
        WHERE order_id = $1
          AND order_status = 'pending'
        `,
          [orderId],
        );
      }

      await client.query(
        `
      UPDATE reservations
      SET status = 'confirmed'
      WHERE order_id = $1
        AND status = 'active'
      `,
        [orderId],
      );

      await client.query(
        `
      UPDATE webhook_events
      SET
        processing_status = 'processed',
        processed_at = CURRENT_TIMESTAMP
      WHERE payment_provider = 'stripe'
        AND provider_event_id = $1
      `,
        [event.id],
      );

      return { received: true, processed: true };
    });
  }
}
