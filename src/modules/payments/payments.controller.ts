import { Controller, Post, Param, Req } from '@nestjs/common';
import { type Request } from 'express';

import { PaymentsService } from './payments.service.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

// Replace AuthGuard with your existing auth guard.

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('checkout/:orderId')
  async checkout(@Param('orderId') orderId: string, @Session() session: UserSession) {
    //const userId = (req as Request & { user: { id: string } }).user.id;
   const userId = session.user.id;
    return this.paymentsService.createCheckout(orderId, userId);
  }
}
