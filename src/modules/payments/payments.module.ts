import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { ConfigModule } from '@nestjs/config';
import { PaymentRepository } from './payment.repository.js';
import { StripeWebhookRepository } from './stripe-webhook/stripe-webhook.repository.js';
import { StripeWebhookService } from './stripe-webhook/stripe-webhook.service.js';
import { StripeWebhookController } from './stripe-webhook/stripe-webhook.controller.js';

@Module({
  imports: [DatabaseModule, ConfigModule],
  controllers: [PaymentsController, StripeWebhookController],
  providers: [
    PaymentsService,
    PaymentRepository,
    StripeWebhookRepository,
    StripeWebhookService,
  ],
})
export class PaymentsModule {}
