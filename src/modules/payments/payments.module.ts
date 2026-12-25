import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { RefundController } from './refund.controller.js';
import { RefundService } from './refund.service.js';
import { RefundRepository } from './refund.repository.js';
import { ConfigModule } from '@nestjs/config';
import { PaymentRepository } from './payment.repository.js';
import { StripeWebhookRepository } from './stripe-webhook/stripe-webhook.repository.js';
import { StripeWebhookService } from './stripe-webhook/stripe-webhook.service.js';
import { StripeWebhookController } from './stripe-webhook/stripe-webhook.controller.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
import { RbacService } from '../rbac/rbac.service.js';

@Module({
  imports: [DatabaseModule, ConfigModule],
  controllers: [PaymentsController, RefundController, StripeWebhookController],
  providers: [
    PaymentsService,
    PaymentRepository,
    RefundService,
    RefundRepository,
    StripeWebhookRepository,
    StripeWebhookService,
    RbacGuard,
    RbacRepository,
    RbacService,
  ],
})
export class PaymentsModule {}
