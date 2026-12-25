import {
  Injectable,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import Stripe from 'stripe';
import { ConfigService } from '@nestjs/config';
import { RefundRepository } from './refund.repository.js';
import { PaymentRepository } from './payment.repository.js';

@Injectable()
export class RefundService {
  private readonly stripe: Stripe;

  constructor(
    private readonly configService: ConfigService,
    private readonly refundRepository: RefundRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {
    this.stripe = new Stripe(
      this.configService.getOrThrow<string>('STRIPE_SECRET_KEY'),
    );
  }

  private stripeToDbStatus(status: string): string {
    switch (status) {
      case 'succeeded':
        return 'completed';
      case 'canceled':
        return 'cancelled';
      default:
        return status;
    }
  }

  async createRefund(
    paymentId: string,
    userId: string,
    amount: number,
    reason: string | null,
  ) {
    const paymentResult = await this.paymentRepository.getPaymentById(
      paymentId,
      userId,
    );

    if (paymentResult.rowCount === 0) {
      throw new NotFoundException('Payment not found');
    }

    const payment = paymentResult.rows[0];

    if (payment.payment_provider !== 'stripe') {
      throw new BadRequestException('Only Stripe payments can be refunded');
    }

    if (!payment.provider_payment_id) {
      throw new BadRequestException('No provider payment to refund');
    }

    if (!['captured', 'partially_refunded'].includes(payment.payment_status)) {
      throw new BadRequestException(
        `Cannot refund payment with status: ${payment.payment_status}`,
      );
    }

    const capturedAmount = Number(payment.captured_amount ?? 0);
    const refundedAmount = Number(payment.refunded_amount ?? 0);
    const alreadyRefunded = capturedAmount - refundedAmount;

    if (amount <= 0) {
      throw new BadRequestException('Refund amount must be greater than zero');
    }

    if (amount > alreadyRefunded) {
      throw new BadRequestException(
        `Refund amount exceeds remaining capturable amount`,
      );
    }

    const idempotencyKey = `refund_${paymentId}_${amount}_${Date.now()}`;

    const existing =
      await this.refundRepository.findByIdempotencyKey(idempotencyKey);
    if (existing.rowCount !== 0) {
      return existing.rows[0];
    }

    const refundRecord = await this.refundRepository.createRefund(
      paymentId,
      payment.order_id,
      amount / 100,
      reason,
      idempotencyKey,
    );

    try {
      const stripeRefund = await this.stripe.refunds.create(
        {
          payment_intent: payment.provider_payment_id,
          amount,
          reason: reason ?? undefined,
          metadata: {
            paymentId,
            orderId: payment.order_id,
          },
        },
        { idempotencyKey },
      );

      await this.refundRepository.updateRefundStatus(
        refundRecord.rows[0].refund_id,
        this.stripeToDbStatus(stripeRefund.status ?? 'pending'),
        stripeRefund.id,
      );

      return {
        refundId: refundRecord.rows[0].refund_id,
        providerRefundId: stripeRefund.id,
        status: this.stripeToDbStatus(stripeRefund.status ?? 'pending'),
        amount: stripeRefund.amount / 100,
      };
    } catch (error) {
      await this.refundRepository.updateRefundStatus(
        refundRecord.rows[0].refund_id,
        'failed',
        null,
      );
      throw new InternalServerErrorException('Unable to create Stripe refund', {
        cause: error,
      });
    }
  }

  async handleRefundUpdated(
    refundId: string,
    status: string,
    providerRefundId: string,
  ) {
    const result = await this.refundRepository.updateRefundStatus(
      refundId,
      this.stripeToDbStatus(status),
      providerRefundId,
    );
    return result.rowCount !== 0;
  }
}
