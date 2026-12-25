import { BadRequestException, Injectable } from '@nestjs/common';
import { type PoolClient, type QueryResultRow } from 'pg';
import { DatabaseService } from '../../../database/database.service.js';
import { Stripe } from 'stripe';

interface OrderRow extends QueryResultRow {
  order_id: string;
  order_status: string;
  total_amount: string;
  currency: string | null;
}

interface PaymentRow extends QueryResultRow {
  payment_id: string;
  payment_status: string;
  provider_payment_id: string | null;
  stripe_checkout_session_id: string | null;
  currency: string | null;
}

interface ReservationRow extends QueryResultRow {
  status: string;
  is_valid: boolean;
}

interface WebhookEventRow extends QueryResultRow {
  webhook_event_id: string;
}

interface ReconciliationCaseRow extends QueryResultRow {
  reconciliation_case_id: string;
}

@Injectable()
export class StripeWebhookRepository {
  constructor(private readonly db: DatabaseService) {}

  async handlePaidCheckoutSession(
    event: Stripe.Event,
    session: Stripe.Checkout.Session,
    paymentId: string,
    orderId: string,
    paymentIntentId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const webhookEventId = await this.insertWebhookEvent(
        client,
        event,
        paymentId,
      );

      if (!webhookEventId) {
        return { received: true, duplicate: true };
      }

      const { order, payment } = await this.lockOrderAndPayment(
        client,
        paymentId,
        orderId,
      );

      this.assertSessionMatchesPayment(payment, session);

      const isAlreadyPaid =
        ['captured', 'partially_refunded', 'refunded'].includes(
          payment.payment_status,
        ) && payment.provider_payment_id === paymentIntentId;

      if (
        ['captured', 'partially_refunded', 'refunded'].includes(
          payment.payment_status,
        ) &&
        !isAlreadyPaid
      ) {
        throw new BadRequestException(
          'Payment is already associated with another PaymentIntent',
        );
      }

      if (
        !isAlreadyPaid &&
        !['pending', 'authorized', 'failed', 'cancelled'].includes(
          payment.payment_status,
        )
      ) {
        throw new BadRequestException(
          `Cannot capture payment with status: ${payment.payment_status}`,
        );
      }

      if (session.amount_total === null) {
        throw new BadRequestException('Missing payment amount');
      }

      const reservationResult = await client.query<ReservationRow>(
        `
        SELECT
          status,
          (
            status = 'active'
            AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
          ) AS is_valid
        FROM reservations
        WHERE order_id = $1
        FOR UPDATE
        `,
        [orderId],
      );

      const expectedAmount = Math.round(Number(order.total_amount) * 100);
      const amountMatches = session.amount_total === expectedAmount;
      const actualCurrency = session.currency?.toUpperCase();
      const expectedCurrency = order.currency?.toUpperCase() ?? null;
      const currencyMatches =
        expectedCurrency !== null &&
        payment.currency?.toUpperCase() === expectedCurrency &&
        actualCurrency === expectedCurrency;
      const reservationsAreValid =
        reservationResult.rows.length === 0 ||
        reservationResult.rows.every((reservation) => reservation.is_valid);
      const paymentStateAllowsFulfillment = ![
        'partially_refunded',
        'refunded',
      ].includes(payment.payment_status);

      if (
        isAlreadyPaid &&
        ['captured', 'partially_refunded'].includes(payment.payment_status) &&
        order.order_status === 'confirmed' &&
        amountMatches &&
        currencyMatches
      ) {
        await this.markWebhookEventProcessed(client, event.id);
        return { received: true, processed: true, alreadyApplied: true };
      }

      if (!isAlreadyPaid) {
        await client.query(
          `
          UPDATE payments
          SET
            provider_payment_id = $1,
            payment_status = 'captured',
            captured_amount = $2,
            currency = COALESCE($3, currency),
            failure_reason = NULL,
            updated_at = CURRENT_TIMESTAMP
          WHERE payment_id = $4
          `,
          [
            paymentIntentId,
            session.amount_total / 100,
            actualCurrency ?? null,
            paymentId,
          ],
        );
      }

      const canConfirmOrder =
        ['pending', 'ready_for_payment', 'payment_pending'].includes(
          order.order_status,
        ) &&
        reservationsAreValid &&
        amountMatches &&
        currencyMatches &&
        paymentStateAllowsFulfillment;

      if (canConfirmOrder) {
        await client.query(
          `
          UPDATE orders
          SET
            order_status = 'confirmed',
            updated_at = CURRENT_TIMESTAMP
          WHERE order_id = $1
            AND order_status IN ('pending', 'ready_for_payment', 'payment_pending')
          `,
          [orderId],
        );

        await client.query(
          `
          UPDATE reservations
          SET status = 'confirmed'
          WHERE order_id = $1
            AND status = 'active'
            AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
          `,
          [orderId],
        );

        await this.markWebhookEventProcessed(client, event.id);
        return { received: true, processed: true };
      }

      const reasonCode = !amountMatches
        ? 'amount_mismatch'
        : !currencyMatches
          ? 'currency_mismatch'
          : !paymentStateAllowsFulfillment
          ? 'payment_state_not_fulfillable'
          : !['pending', 'ready_for_payment', 'payment_pending'].includes(
                order.order_status,
              )
            ? 'order_not_payable'
            : 'reservations_unavailable';

      const caseResult = await client.query<ReconciliationCaseRow>(
        `
        INSERT INTO payment_reconciliation_cases (
          payment_id,
          order_id,
          webhook_event_id,
          reason_code,
          details
        )
        VALUES ($1, $2, $3, $4, $5::jsonb)
        ON CONFLICT
        DO NOTHING
        RETURNING reconciliation_case_id
        `,
        [
          paymentId,
          orderId,
          webhookEventId,
          reasonCode,
          JSON.stringify({
            orderStatus: order.order_status,
            reservationCount: reservationResult.rows.length,
            validReservationCount: reservationResult.rows.filter(
              (reservation) => reservation.is_valid,
            ).length,
            expectedAmount,
            actualAmount: session.amount_total,
            expectedCurrency,
            actualCurrency,
            paymentIntentId,
            checkoutSessionId: session.id,
          }),
        ],
      );
      const reconciliationCaseId =
        caseResult.rows[0]?.reconciliation_case_id ??
        (
          await client.query<ReconciliationCaseRow>(
            `
            SELECT reconciliation_case_id
            FROM payment_reconciliation_cases
            WHERE payment_id = $1
              AND case_status IN ('open', 'in_review', 'refund_pending')
            ORDER BY created_at DESC
            LIMIT 1
            `,
            [paymentId],
          )
        ).rows[0]?.reconciliation_case_id ??
        null;

      await this.markWebhookEventProcessed(client, event.id);

      return {
        received: true,
        processed: true,
        requiresReview: true,
        reconciliationCaseId,
      };
    });
  }

  async recordAwaitingPaymentEvent(
    event: Stripe.Event,
    session: Stripe.Checkout.Session,
    paymentId: string,
    orderId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const webhookEventId = await this.insertWebhookEvent(
        client,
        event,
        paymentId,
      );

      if (!webhookEventId) {
        return { received: true, duplicate: true };
      }

      const { payment } = await this.lockOrderAndPayment(
        client,
        paymentId,
        orderId,
      );

      this.assertSessionMatchesPayment(payment, session);
      await this.markWebhookEventProcessed(client, event.id);

      return {
        received: true,
        awaitingPayment: payment.payment_status === 'pending',
        ignored: payment.payment_status !== 'pending',
      };
    });
  }

  async handleCheckoutSessionFailure(
    event: Stripe.Event,
    session: Stripe.Checkout.Session,
    paymentId: string,
    orderId: string,
    status: 'failed' | 'cancelled',
  ) {
    return this.db.withTransaction(async (client) => {
      const webhookEventId = await this.insertWebhookEvent(
        client,
        event,
        paymentId,
      );

      if (!webhookEventId) {
        return { received: true, duplicate: true };
      }

      const { payment } = await this.lockOrderAndPayment(
        client,
        paymentId,
        orderId,
      );

      this.assertSessionMatchesPayment(payment, session);

      if (payment.payment_status === 'pending') {
        await client.query(
          `
          UPDATE payments
          SET
            payment_status = $1,
            failure_reason = $2,
            updated_at = CURRENT_TIMESTAMP
          WHERE payment_id = $3
          `,
          [
            status,
            status === 'cancelled'
              ? 'Checkout Session expired'
              : 'Asynchronous payment failed',
            paymentId,
          ],
        );

        await client.query(
          `
          UPDATE orders
          SET
            order_status = 'ready_for_payment',
            updated_at = CURRENT_TIMESTAMP
          WHERE order_id = $1
            AND order_status = 'payment_pending'
          `,
          [orderId],
        );
      }

      await this.markWebhookEventProcessed(client, event.id);

      return {
        received: true,
        processed: true,
        ignored: payment.payment_status !== 'pending',
      };
    });
  }

  async handlePaymentAttemptFailure(
    event: Stripe.Event,
    paymentIntent: Stripe.PaymentIntent,
    paymentId: string,
    orderId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const webhookEventId = await this.insertWebhookEvent(
        client,
        event,
        paymentId,
      );

      if (!webhookEventId) {
        return { received: true, duplicate: true };
      }

      const { payment } = await this.lockOrderAndPayment(
        client,
        paymentId,
        orderId,
      );

      if (
        payment.provider_payment_id &&
        payment.provider_payment_id !== paymentIntent.id
      ) {
        throw new BadRequestException('PaymentIntent does not match payment');
      }

      if (payment.payment_status === 'captured') {
        await this.markWebhookEventProcessed(client, event.id);
        return { received: true, ignored: true };
      }

      await client.query(
        `
        UPDATE payments
        SET
          failure_reason = $1,
          updated_at = CURRENT_TIMESTAMP
        WHERE payment_id = $2
        `,
        [
          paymentIntent.last_payment_error?.message ?? 'Payment attempt failed',
          paymentId,
        ],
      );

      await this.markWebhookEventProcessed(client, event.id);
      return { received: true, processed: true };
    });
  }

  async handleRefundUpdated(
    event: Stripe.Event,
    refund: Stripe.Refund,
    paymentIntentId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const webhookEventId = await this.insertWebhookEvent(client, event, null);

      if (!webhookEventId) {
        return { received: true, duplicate: true };
      }

      const paymentResult = await client.query(
        `
        SELECT payment_id, order_id, payment_status, refunded_amount
        FROM payments
        WHERE provider_payment_id = $1
          AND payment_provider = 'stripe'
        FOR UPDATE
        `,
        [paymentIntentId],
      );

      if (paymentResult.rowCount === 0) {
        await this.markWebhookEventProcessed(client, event.id);
        return { received: true, ignored: true };
      }

      const payment = paymentResult.rows[0];

      const existingRefund = await client.query(
        `
        SELECT refund_id, refund_status
        FROM refunds
        WHERE provider_refund_id = $1
        `,
        [refund.id],
      );

      if (existingRefund.rowCount !== 0) {
        await this.markWebhookEventProcessed(client, event.id);
        return { received: true, duplicate: true };
      }

      const refundResult = await client.query(
        `
        INSERT INTO refunds (
          payment_id,
          order_id,
          provider_refund_id,
          refund_amount,
          refund_reason,
          refund_status,
          idempotency_key,
          processed_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING refund_id, refund_status, provider_refund_id
        `,
        [
          payment.payment_id,
          payment.order_id,
          refund.id,
          refund.amount / 100,
          refund.reason ?? null,
          refund.status,
          `webhook_${event.id}`,
          refund.status !== 'pending' ? new Date().toISOString() : null,
        ],
      );

      if (
        refund.status === 'succeeded' ||
        refund.status === 'failed' ||
        refund.status === 'canceled'
      ) {
        await client.query(
          `
          UPDATE payments
          SET refunded_amount = COALESCE(refunded_amount, 0) + $1,
              updated_at = CURRENT_TIMESTAMP
          WHERE payment_id = $2
            AND payment_status IN ('captured', 'partially_refunded')
          `,
          [
            refund.status === 'succeeded' ? refund.amount / 100 : 0,
            payment.payment_id,
          ],
        );
      }

      await this.markWebhookEventProcessed(client, event.id);

      return {
        received: true,
        processed: true,
        refundId: refundResult.rows[0].refund_id,
        refundStatus: refund.status,
      };
    });
  }

  private async lockOrderAndPayment(
    client: PoolClient,
    paymentId: string,
    orderId: string,
  ) {
    const orderResult = await client.query<OrderRow>(
      `
      SELECT order_id, order_status, total_amount, currency
      FROM orders
      WHERE order_id = $1
      FOR UPDATE
      `,
      [orderId],
    );

    if (orderResult.rowCount === 0) {
      throw new BadRequestException('Order not found');
    }

    const paymentResult = await client.query<PaymentRow>(
      `
      SELECT
        payment_id,
        payment_status,
        provider_payment_id,
        stripe_checkout_session_id,
        currency
      FROM payments
      WHERE payment_id = $1
        AND order_id = $2
        AND payment_provider = 'stripe'
      FOR UPDATE
      `,
      [paymentId, orderId],
    );

    if (paymentResult.rowCount === 0) {
      throw new BadRequestException('Payment not found');
    }

    return {
      order: orderResult.rows[0],
      payment: paymentResult.rows[0],
    };
  }

  private assertSessionMatchesPayment(
    payment: PaymentRow,
    session: Stripe.Checkout.Session,
  ) {
    if (payment.stripe_checkout_session_id !== session.id) {
      throw new BadRequestException('Checkout Session does not match payment');
    }
  }

  private async insertWebhookEvent(
    client: PoolClient,
    event: Stripe.Event,
    paymentId: string | null,
  ) {
    const eventResult = await client.query<WebhookEventRow>(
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

    return eventResult.rows[0]?.webhook_event_id ?? null;
  }

  private async markWebhookEventProcessed(client: PoolClient, eventId: string) {
    await client.query(
      `
      UPDATE webhook_events
      SET
        processing_status = 'processed',
        processed_at = CURRENT_TIMESTAMP
      WHERE payment_provider = 'stripe'
        AND provider_event_id = $1
      `,
      [eventId],
    );
  }
}
