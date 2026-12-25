import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { StripeWebhookRepository } from './stripe-webhook.repository.js';

@Injectable()
export class StripeWebhookService {
  private readonly stripe: Stripe;

  constructor(
    private readonly configService: ConfigService,
    private readonly stripeWebhookRepository: StripeWebhookRepository,
  ) {
    this.stripe = new Stripe(
      this.configService.getOrThrow<string>('STRIPE_SECRET_KEY'),
    );
  }

  async handleEvent(signature: string, rawBody: Buffer) {
    let event: Stripe.Event;

    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.configService.getOrThrow<string>('STRIPE_WEBHOOK_SECRET'),
      );
    } catch {
      throw new BadRequestException('Invalid Stripe signature');
    }

    if (event.type === 'payment_intent.payment_failed') {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;

      const paymentId = paymentIntent.metadata?.paymentId;
      const orderId = paymentIntent.metadata?.orderId;

      if (!paymentId || !orderId) {
        throw new BadRequestException('Missing payment metadata');
      }

      return this.stripeWebhookRepository.handlePaymentAttemptFailure(
        event,
        paymentIntent,
        paymentId,
        orderId,
      );
    }

    if (event.type === 'charge.refunded') {
      const refund = event.data.object as unknown as Stripe.Refund;

      const paymentIntentId =
        typeof refund.payment_intent === 'string'
          ? refund.payment_intent
          : refund.payment_intent?.id;

      if (!paymentIntentId) {
        throw new BadRequestException('Missing payment intent on refund');
      }

      return this.stripeWebhookRepository.handleRefundUpdated(
        event,
        refund,
        paymentIntentId,
      );
    }

    const checkoutSessionEvents = [
      'checkout.session.completed',
      'checkout.session.expired',
      'checkout.session.async_payment_failed',
      'checkout.session.async_payment_succeeded',
    ];

    if (!checkoutSessionEvents.includes(event.type)) {
      return { received: true, ignored: true };
    }

    const session = event.data.object as Stripe.Checkout.Session;
    const paymentId = session.metadata?.paymentId;
    const orderId = session.metadata?.orderId;

    if (!paymentId || !orderId) {
      throw new BadRequestException('Missing payment metadata');
    }

    if (
      event.type === 'checkout.session.expired' ||
      event.type === 'checkout.session.async_payment_failed'
    ) {
      return this.stripeWebhookRepository.handleCheckoutSessionFailure(
        event,
        session,
        paymentId,
        orderId,
        event.type === 'checkout.session.expired' ? 'cancelled' : 'failed',
      );
    }

    if (
      event.type === 'checkout.session.completed' &&
      session.payment_status !== 'paid'
    ) {
      return this.stripeWebhookRepository.recordAwaitingPaymentEvent(
        event,
        session,
        paymentId,
        orderId,
      );
    }

    if (session.payment_status !== 'paid') {
      throw new BadRequestException(
        'Asynchronous payment success event is not marked paid',
      );
    }

    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id;

    if (!paymentIntentId || session.amount_total === null) {
      throw new BadRequestException('Missing payment details');
    }

    return this.stripeWebhookRepository.handlePaidCheckoutSession(
      event,
      session,
      paymentId,
      orderId,
      paymentIntentId,
    );
  }
}
