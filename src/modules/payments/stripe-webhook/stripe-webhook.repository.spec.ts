import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../../../database/database.service.js';
import Stripe from 'stripe';
import { StripeWebhookRepository } from './stripe-webhook.repository.js';

describe('StripeWebhookRepository', () => {
  let repository: StripeWebhookRepository;
  const client = { query: vi.fn() };
  const database = {
    query: vi.fn(),
    withTransaction: vi.fn(),
  };
  let order: Record<string, unknown>;
  let payment: Record<string, unknown>;
  let reservations: Array<Record<string, unknown>>;
  let duplicateEvent: boolean;

  beforeEach(async () => {
    vi.clearAllMocks();
    order = {
      order_id: 'order-1',
      order_status: 'pending',
      total_amount: '12.50',
      currency: 'CAD',
    };
    payment = {
      payment_id: 'payment-1',
      payment_status: 'pending',
      provider_payment_id: null,
      stripe_checkout_session_id: 'cs_test_1',
      currency: 'CAD',
    };
    reservations = [{ status: 'active', is_valid: true }];
    duplicateEvent = false;

    client.query.mockImplementation(async (query: string) => {
      const normalizedQuery = query.replace(/\s+/g, ' ').trim().toLowerCase();

      if (normalizedQuery.startsWith('insert into webhook_events')) {
        return {
          rowCount: duplicateEvent ? 0 : 1,
          rows: duplicateEvent ? [] : [{ webhook_event_id: 'webhook-1' }],
        };
      }

      if (normalizedQuery.includes('from orders')) {
        return { rowCount: 1, rows: [order] };
      }

      if (normalizedQuery.includes('from payments')) {
        return { rowCount: 1, rows: [payment] };
      }

      if (normalizedQuery.includes('from reservations')) {
        return { rowCount: reservations.length, rows: reservations };
      }

      if (
        normalizedQuery.startsWith('insert into payment_reconciliation_cases')
      ) {
        return {
          rowCount: 1,
          rows: [{ reconciliation_case_id: 'case-1' }],
        };
      }

      return { rowCount: 1, rows: [] };
    });

    database.withTransaction.mockImplementation((callback) => callback(client));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StripeWebhookRepository,
        { provide: DatabaseService, useValue: database },
      ],
    }).compile();

    repository = module.get<StripeWebhookRepository>(StripeWebhookRepository);
  });

  function createPaidSessionEvent() {
    const session = {
      id: 'cs_test_1',
      metadata: { paymentId: 'payment-1', orderId: 'order-1' },
      payment_status: 'paid',
      payment_intent: 'pi_test_1',
      amount_total: 1250,
      currency: 'cad',
    } as Stripe.Checkout.Session;
    const event = {
      id: 'evt_paid_1',
      type: 'checkout.session.async_payment_succeeded',
      data: { object: session },
    } as Stripe.Event;

    return { event, session };
  }

  it.each(['failed', 'cancelled'])(
    'captures a verified late success after a prior %s attempt state',
    async (priorStatus) => {
      payment.payment_status = priorStatus;
      const { event, session } = createPaidSessionEvent();

      await expect(
        repository.handlePaidCheckoutSession(
          event,
          session,
          'payment-1',
          'order-1',
          'pi_test_1',
        ),
      ).resolves.toEqual({ received: true, processed: true });

      const updatePayment = client.query.mock.calls.find(
        ([query]) =>
          typeof query === 'string' &&
          query.includes('UPDATE payments') &&
          query.includes("payment_status = 'captured'"),
      );
      expect(updatePayment?.[1]).toEqual([
        'pi_test_1',
        12.5,
        'CAD',
        'payment-1',
      ]);
      expect(
        client.query.mock.calls.some(
          ([query]) =>
            typeof query === 'string' &&
            query.includes("order_status = 'confirmed'"),
        ),
      ).toBe(true);

      const selectQueries = client.query.mock.calls
        .map(([query]) =>
          typeof query === 'string'
            ? query.replace(/\s+/g, ' ').trim().toLowerCase()
            : '',
        )
        .filter((query) => query.startsWith('select'));
      expect(selectQueries[0]).toContain('from orders');
      expect(selectQueries[1]).toContain('from payments');
    },
  );

  it('records capture for manual review when reservations are unavailable', async () => {
    payment.payment_status = 'cancelled';
    reservations = [{ status: 'expired', is_valid: false }];
    const { event, session } = createPaidSessionEvent();

    await expect(
      repository.handlePaidCheckoutSession(
        event,
        session,
        'payment-1',
        'order-1',
        'pi_test_1',
      ),
    ).resolves.toMatchObject({
      received: true,
      processed: true,
      requiresReview: true,
      reconciliationCaseId: 'case-1',
    });

    const queries = client.query.mock.calls.map(([query]) =>
      String(query).replace(/\s+/g, ' ').trim().toLowerCase(),
    );
    expect(queries.some((query) => query.includes('update payments'))).toBe(
      true,
    );
    expect(
      queries.some((query) =>
        query.includes('insert into payment_reconciliation_cases'),
      ),
    ).toBe(true);
    expect(
      queries.some((query) => query.includes("order_status = 'confirmed'")),
    ).toBe(false);
  });

  it('records capture for manual review when the order is no longer payable', async () => {
    payment.payment_status = 'failed';
    order.order_status = 'cancelled';
    const { event, session } = createPaidSessionEvent();

    await expect(
      repository.handlePaidCheckoutSession(
        event,
        session,
        'payment-1',
        'order-1',
        'pi_test_1',
      ),
    ).resolves.toMatchObject({
      received: true,
      processed: true,
      requiresReview: true,
    });

    const caseInsert = client.query.mock.calls.find(
      ([query]) =>
        typeof query === 'string' &&
        query.includes('INSERT INTO payment_reconciliation_cases'),
    );
    expect(caseInsert?.[1][3]).toBe('order_not_payable');
    expect(
      client.query.mock.calls.some(
        ([query]) =>
          typeof query === 'string' &&
          query.includes("order_status = 'confirmed'"),
      ),
    ).toBe(false);
  });

  it('deduplicates an already-recorded webhook before changing payment state', async () => {
    duplicateEvent = true;
    const { event, session } = createPaidSessionEvent();

    await expect(
      repository.handlePaidCheckoutSession(
        event,
        session,
        'payment-1',
        'order-1',
        'pi_test_1',
      ),
    ).resolves.toEqual({ received: true, duplicate: true });

    expect(client.query).toHaveBeenCalledTimes(1);
  });

  it('records an unpaid completed session without changing payment state', async () => {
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

    await expect(
      repository.recordAwaitingPaymentEvent(
        event,
        session,
        'payment-1',
        'order-1',
      ),
    ).resolves.toEqual({
      received: true,
      awaitingPayment: true,
      ignored: false,
    });

    expect(
      client.query.mock.calls.some(
        ([query]) =>
          typeof query === 'string' && query.includes('UPDATE payments'),
      ),
    ).toBe(false);
  });

  it('does not downgrade a captured payment when expiry arrives later', async () => {
    payment.payment_status = 'captured';
    payment.provider_payment_id = 'pi_test_1';
    const session = {
      id: 'cs_test_1',
      metadata: { paymentId: 'payment-1', orderId: 'order-1' },
    } as Stripe.Checkout.Session;
    const event = {
      id: 'evt_expired_late',
      type: 'checkout.session.expired',
      data: { object: session },
    } as Stripe.Event;

    await expect(
      repository.handleCheckoutSessionFailure(
        event,
        session,
        'payment-1',
        'order-1',
        'cancelled',
      ),
    ).resolves.toMatchObject({
      received: true,
      processed: true,
      ignored: true,
    });

    expect(
      client.query.mock.calls.some(
        ([query]) =>
          typeof query === 'string' && query.includes('UPDATE payments'),
      ),
    ).toBe(false);
  });

  it('keeps payment_intent.payment_failed non-terminal while checkout is pending', async () => {
    const paymentIntent = {
      id: 'pi_test_1',
      metadata: { paymentId: 'payment-1', orderId: 'order-1' },
      last_payment_error: { message: 'Declined' },
    } as Stripe.PaymentIntent;
    const event = {
      id: 'evt_failed_1',
      type: 'payment_intent.payment_failed',
      data: { object: paymentIntent },
    } as Stripe.Event;

    await repository.handlePaymentAttemptFailure(
      event,
      paymentIntent,
      'payment-1',
      'order-1',
    );

    const paymentUpdate = client.query.mock.calls.find(
      ([query]) =>
        typeof query === 'string' && query.includes('UPDATE payments'),
    );
    expect(paymentUpdate?.[0]).not.toContain('payment_status');
    expect(paymentUpdate?.[1]).toEqual(['Declined', 'payment-1']);
  });
});
