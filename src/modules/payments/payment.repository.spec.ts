import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../../database/database.service.js';
import { PaymentRepository } from './payment.repository.js';

describe('PaymentRepository', () => {
  let repository: PaymentRepository;
  const client = { query: vi.fn() };
  const database = {
    query: vi.fn(),
    withTransaction: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    database.withTransaction.mockImplementation((callback) => callback(client));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentRepository,
        { provide: DatabaseService, useValue: database },
      ],
    }).compile();

    repository = module.get<PaymentRepository>(PaymentRepository);
  });

  it('returns the existing pending attempt instead of inserting another', async () => {
    const attempt = {
      payment_id: 'payment-1',
      idempotency_key: 'checkout_order-1_attempt-1',
      stripe_checkout_session_id: 'cs_test_1',
    };
    client.query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ order_status: 'pending' }],
      })
      .mockResolvedValueOnce({ rowCount: 1, rows: [attempt] });

    await expect(
      repository.getOrCreatePaymentAttempt(
        'order-1',
        'user-1',
        'stripe',
        0,
        'CAD',
      ),
    ).resolves.toEqual(attempt);

    expect(database.withTransaction).toHaveBeenCalledTimes(1);
    expect(client.query).toHaveBeenCalledTimes(2);
  });

  it('creates a new attempt with a stable persisted idempotency key', async () => {
    client.query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ order_status: 'pending' }],
      })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            payment_id: 'payment-2',
            idempotency_key: 'returned-key',
            stripe_checkout_session_id: null,
          },
        ],
      });

    const attempt = await repository.getOrCreatePaymentAttempt(
      'order-1',
      'user-1',
      'stripe',
      0,
      'CAD',
    );

    expect(attempt.idempotency_key).toBe('returned-key');
    expect(client.query.mock.calls[2][1][5]).toMatch(
      /^checkout_order-1_[0-9a-f-]{36}$/,
    );
    expect(client.query).toHaveBeenCalledTimes(3);
  });
});
