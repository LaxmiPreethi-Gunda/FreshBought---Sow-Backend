import { Controller, Post, Param, Req, UseGuards } from '@nestjs/common';
import { type Request } from 'express';

import { PaymentsService } from './payments.service.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';

// Replace AuthGuard with your existing auth guard.

@UseGuards(RbacGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @RequirePermissions('payments:create')
  @Post('checkout/:orderId')
  async checkout(
    @Param('orderId') orderId: string,
    @Session() session: UserSession,
  ) {
    //const userId = (req as Request & { user: { id: string } }).user.id;
    const userId = session.user.id;
    return this.paymentsService.createCheckout(orderId, userId);
  }
}
