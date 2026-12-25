import {
  Injectable,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

import Stripe from 'stripe';
import { ConfigService } from '@nestjs/config';
import { PaymentRepository } from './payment.repository.js';

@Injectable()
export class PaymentsService {
  private stripe: Stripe;

  constructor(
    private readonly configService: ConfigService,
    private readonly paymentRepository: PaymentRepository,
  ) {
    this.stripe = new Stripe(
      this.configService.getOrThrow<string>('STRIPE_SECRET_KEY'),
    );
  }

  async createCheckout(orderId: string, userId: string) {
    const orderResult = await this.paymentRepository.createCheckout(
      orderId,
      userId,
    );

    if (orderResult.rowCount === 0) {
      throw new NotFoundException('Order not found');
    }

    const order = orderResult.rows[0];

    if (order.order_status !== 'pending') {
      throw new BadRequestException('Order is not available for checkout');
    }

    const amountInCents = Math.round(Number(order.total_amount) * 100);

    if (amountInCents <= 0) {
      throw new BadRequestException('Invalid order amount');
    }

    const currency = order.currency.toLowerCase();

    if (currency !== 'cad') {
      throw new BadRequestException('Unsupported currency');
    }

    const payment = await this.paymentRepository.getOrCreatePaymentAttempt(
      order.order_id,
      userId,
      'stripe',
      0,
      order.currency,
    );

    const paymentId = payment.payment_id;

    try {
      const session = await this.stripe.checkout.sessions.create(
        {
          mode: 'payment',

          line_items: [
            {
              price_data: {
                currency,
                product_data: {
                  name: `FreshBought Order`,
                  description: `Order ${order.order_id}`,
                },
                unit_amount: amountInCents,
              },
              quantity: 1,
            },
          ],

          metadata: {
            orderId: order.order_id,
            paymentId,
          },

          payment_intent_data: {
            metadata: {
              orderId: order.order_id,
              paymentId,
            },
          },

          success_url:
            `${this.configService.getOrThrow('FRONTEND_URL')}` +
            `/checkout/success?session_id={CHECKOUT_SESSION_ID}&order_id=${encodeURIComponent(orderId)}&payment_id=${encodeURIComponent(paymentId)}`,

          cancel_url:
            `${this.configService.getOrThrow('FRONTEND_URL')}` +
            `/checkout/cancel?order_id=${encodeURIComponent(orderId)}`,
        },
        {
          idempotencyKey: payment.idempotency_key,
        },
      );

      await this.paymentRepository.storeSession(session.id, paymentId);

      return {
        paymentId,
        checkoutUrl: session.url,
      };
    } catch (error) {
      throw new InternalServerErrorException(
        'Unable to create Stripe checkout',
        { cause: error },
      );
    }
  }

  async createStripeCheckout(
    orderId: string,
    userId: string,
    amountInCents: number,
    currency: string,
  ) {
    const payment = await this.paymentRepository.getOrCreatePaymentAttempt(
      orderId,
      userId,
      'stripe',
      amountInCents / 100,
      currency,
    );

    const paymentId = payment.payment_id;

    try {
      const session = await this.stripe.checkout.sessions.create(
        {
          mode: 'payment',

          line_items: [
            {
              price_data: {
                currency,
                product_data: {
                  name: `FreshBought Order`,
                  description: `Order ${orderId}`,
                },
                unit_amount: amountInCents,
              },
              quantity: 1,
            },
          ],

          metadata: {
            orderId,
            paymentId,
          },

          payment_intent_data: {
            metadata: {
              orderId,
              paymentId,
            },
          },

          success_url:
            `${this.configService.getOrThrow('FRONTEND_URL')}` +
            `/checkout/success?session_id={CHECKOUT_SESSION_ID}&order_id=${encodeURIComponent(orderId)}&payment_id=${encodeURIComponent(paymentId)}`,

          cancel_url:
            `${this.configService.getOrThrow('FRONTEND_URL')}` +
            `/checkout/cancel?order_id=${encodeURIComponent(orderId)}`,
        },
        {
          idempotencyKey: payment.idempotency_key,
        },
      );

      await this.paymentRepository.storeSession(session.id, paymentId);

      return {
        paymentId,
        checkoutUrl: session.url,
      };
    } catch (error) {
      throw new InternalServerErrorException(
        'Unable to create Stripe checkout',
        { cause: error },
      );
    }
  }
}
