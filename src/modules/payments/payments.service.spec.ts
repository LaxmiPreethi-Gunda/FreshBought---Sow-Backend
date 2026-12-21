import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PaymentRepository } from './payment.repository.js';
import { PaymentsService } from './payments.service.js';

describe('PaymentsService', () => {
  let service: PaymentsService;
  const paymentRepository = {
    createCheckout: vi.fn(),
    getOrCreatePaymentAttempt: vi.fn(),
    storeSession: vi.fn(),
  };
  const stripe = {
    checkout: {
      sessions: {
        create: vi.fn(),
      },
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const configService = {
      getOrThrow: vi.fn((key: string) => {
        const values: Record<string, string> = {
          STRIPE_SECRET_KEY: 'sk_test',
          FRONTEND_URL: 'http://localhost:3001',
        };
        return values[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: ConfigService, useValue: configService },
        { provide: PaymentRepository, useValue: paymentRepository },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    Reflect.set(service, 'stripe', stripe);
  });

  it('reuses the pending payment attempt idempotency key on checkout retries', async () => {
    paymentRepository.createCheckout.mockResolvedValue({
      rowCount: 1,
      rows: [
        {
          order_id: 'order-1',
          order_status: 'pending',
          total_amount: '12.50',
          currency: 'CAD',
        },
      ],
    });
    paymentRepository.getOrCreatePaymentAttempt.mockResolvedValue({
      payment_id: 'payment-1',
      idempotency_key: 'checkout_order-1_attempt-1',
    });
    stripe.checkout.sessions.create.mockResolvedValue({
      id: 'cs_test_1',
      url: 'https://checkout.stripe.test/session',
    });

    await service.createCheckout('order-1', 'user-1');
    await service.createCheckout('order-1', 'user-1');

    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(2);
    expect(stripe.checkout.sessions.create.mock.calls[0][1]).toEqual({
      idempotencyKey: 'checkout_order-1_attempt-1',
    });
    expect(stripe.checkout.sessions.create.mock.calls[1][1]).toEqual({
      idempotencyKey: 'checkout_order-1_attempt-1',
    });
    expect(paymentRepository.getOrCreatePaymentAttempt).toHaveBeenCalledTimes(
      2,
    );
    expect(paymentRepository.storeSession).toHaveBeenCalledTimes(2);
  });
});
