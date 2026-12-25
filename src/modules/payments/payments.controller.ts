import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  NotFoundException,
  Query,
} from '@nestjs/common';

import { PaymentsService } from './payments.service.js';
import { PaymentRepository } from './payment.repository.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';

@UseGuards(RbacGuard)
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  @RequirePermissions('payments:create')
  @Post('checkout/:orderId')
  async checkout(
    @Param('orderId') orderId: string,
    @Session() session: UserSession,
  ) {
    const userId = session.user.id;
    return this.paymentsService.createCheckout(orderId, userId);
  }

  @RequirePermissions('payments:read')
  @Post('verify-session/:sessionId')
  async verifySession(
    @Param('sessionId') sessionId: string,
    @Session() session: UserSession,
  ): Promise<{
    verified: boolean;
    paymentStatus: string;
    orderStatus?: string;
    orderId: string;
    paymentId: string;
  }> {
    return this.paymentsService.verifyCheckoutSession(
      sessionId,
      session.user.id,
    );
  }

  @RequirePermissions('payments:read')
  @Get('status/:paymentId')
  async paymentStatus(
    @Param('paymentId') paymentId: string,
    @Session() session: UserSession,
  ) {
    const userId = session.user.id;
    const result = await this.paymentRepository.getPaymentById(
      paymentId,
      userId,
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Payment not found');
    }

    return result.rows[0];
  }

  @RequirePermissions('payments:read')
  @Get()
  async listPayments(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const take = limit ? parseInt(limit, 10) : 50;
    const skip = offset ? parseInt(offset, 10) : 0;
    const result = await this.paymentRepository.listPayments(take, skip);
    return result.rows;
  }
}
