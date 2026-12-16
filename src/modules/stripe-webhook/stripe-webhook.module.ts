import { Module } from '@nestjs/common';
import { StripeWebhookController } from './stripe-webhook.controller.js';
import { StripeWebhookService } from './stripe-webhook.service.js';
import { StripeWebhookRepository } from './stripe-webhook.repository.js';
import { DatabaseModule } from '../../database/database.module.js';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [DatabaseModule,ConfigModule],
  controllers: [StripeWebhookController],
  providers: [StripeWebhookService, StripeWebhookRepository],
})
export class StripeWebhookModule {}
