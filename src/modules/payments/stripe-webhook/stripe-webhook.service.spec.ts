import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { StripeWebhookRepository } from './stripe-webhook.repository.js';
import { StripeWebhookService } from './stripe-webhook.service.js';

describe('StripeWebhookService', () => {
  let service: StripeWebhookService;
  const stripeWebhookRepository = {
    handleCheckoutSessionFailure: vi.fn(),
    handlePaymentAttemptFailure: vi.fn(),
    handlePaidCheckoutSession: vi.fn(),
    recordAwaitingPaymentEvent: vi.fn(),
  };
  const stripe = {
    webhooks: {
      constructEvent: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const configService = {
      getOrThrow: vi.fn((key: string) => {
        const values: Record<string, string> = {
          STRIPE_SECRET_KEY: 'sk_test',
          STRIPE_WEBHOOK_SECRET: 'whsec_test',
        };
        return values[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StripeWebhookService,
        { provide: ConfigService, useValue: configService },
        { provide: StripeWebhookRepository, useValue: stripeWebhookRepository },
      ],
    }).compile();

    service = module.get<StripeWebhookService>(StripeWebhookService);
    Reflect.set(service, 'stripe', stripe);
  });

  it.each([
    ['checkout.session.expired', 'cancelled'],
    ['checkout.session.async_payment_failed', 'failed'],
  ] as const)(
    'routes %s to the corresponding terminal payment state',
    async (eventType, paymentStatus) => {
      const session = {
        id: 'cs_test_1',
        metadata: { paymentId: 'payment-1', orderId: 'order-1' },
      } as Stripe.Checkout.Session;
      const event = {
        id: `evt_${eventType}`,
        type: eventType,
        data: { object: session },
      } as Stripe.Event;
      stripe.webhooks.constructEvent.mockReturnValue(event);

      await service.handleEvent('signature', Buffer.from('payload'));

      expect(
        stripeWebhookRepository.handleCheckoutSessionFailure,
      ).toHaveBeenCalledWith(
        event,
        session,
        'payment-1',
        'order-1',
        paymentStatus,
      );
    },
  );

  it('routes asynchronous payment success through payment capture', async () => {
    const session = {
      id: 'cs_test_1',
      metadata: { paymentId: 'payment-1', orderId: 'order-1' },
      payment_status: 'paid',
      payment_intent: 'pi_test_1',
      amount_total: 1250,
      currency: 'cad',
    } as Stripe.Checkout.Session;
    const event = {
      id: 'evt_async_succeeded',
      type: 'checkout.session.async_payment_succeeded',
      data: { object: session },
    } as Stripe.Event;
    stripe.webhooks.constructEvent.mockReturnValue(event);

    await service.handleEvent('signature', Buffer.from('payload'));

    expect(
      stripeWebhookRepository.handlePaidCheckoutSession,
    ).toHaveBeenCalledWith(event, session, 'payment-1', 'order-1', 'pi_test_1');
  });

  it('records a completed session that is still awaiting an async payment', async () => {
    const session = {
      id: 'cs_test_1',
      metadata: { paymentId: 'payment-1', orderId: 'order-1' },
      payment_status: 'unpaid',
    } as Stripe.Checkout.Session;
    const event = {
      id: 'evt_completed_unpaid',
      type: 'checkout.session.completed',
      data: { object: session },
    } as Stripe.Event;
    stripe.webhooks.constructEvent.mockReturnValue(event);

    await service.handleEvent('signature', Buffer.from('payload'));

    expect(
      stripeWebhookRepository.recordAwaitingPaymentEvent,
    ).toHaveBeenCalledWith(event, session, 'payment-1', 'order-1');
  });
});
