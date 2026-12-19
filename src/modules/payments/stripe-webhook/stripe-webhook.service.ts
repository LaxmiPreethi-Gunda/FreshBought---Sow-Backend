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

    if (event.type !== 'checkout.session.completed') {
      return { received: true, ignored: true };
    }

    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status !== 'paid') {
      return { received: true, awaitingPayment: true };
    }

    const paymentId = session.metadata?.paymentId;
    const orderId = session.metadata?.orderId;

    if (!paymentId || !orderId) {
      throw new BadRequestException('Missing payment metadata');
    }

    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id;

    if (!paymentIntentId || session.amount_total === null) {
      throw new BadRequestException('Missing payment details');
    }

    return this.stripeWebhookRepository.webhookTransaction(
      event,
      session,
      paymentId,
      orderId,
      paymentIntentId,
    );
  }
}
