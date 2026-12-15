import { Module } from '@nestjs/common';
import { StripeWebhookController } from './stripe-webhook.controller.js';
import { StripeWebhookService } from './stripe-webhook.service.js';
import { DatabaseService } from '../../database/database.service.js';
import { StripeWebhookRepository } from './stripe-webhook.repository.js';

@Module({
  imports: [DatabaseService],
  controllers: [StripeWebhookController],
  providers: [StripeWebhookService, StripeWebhookRepository],
})
export class StripeWebhookModule {}
