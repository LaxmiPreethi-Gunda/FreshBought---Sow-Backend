import {
  Controller,
  Post,
  Req,
  Headers,
  HttpCode,
  HttpStatus,
  BadRequestException,
 type RawBodyRequest,
} from '@nestjs/common';

import { Request } from 'express';
import { StripeWebhookService } from './stripe-webhook.service.js';

@Controller('webhooks/stripe')
export class StripeWebhookController {
  constructor(
    private readonly stripeWebhookService: StripeWebhookService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Headers('stripe-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    if (!signature || !req.rawBody) {
      throw new BadRequestException('Missing Stripe signature or raw body');
    }

    return this.stripeWebhookService.handleEvent(
      signature,
      req.rawBody,
    );
  }
}