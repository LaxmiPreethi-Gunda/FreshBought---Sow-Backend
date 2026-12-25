import {
  Controller,
  Post,
  Body,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';

import { RefundService } from './refund.service.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import { z } from 'zod';

const CreateRefundSchema = z.object({
  paymentId: z.string().uuid(),
  amount: z.number().positive(),
  reason: z.string().optional(),
});

@UseGuards(RbacGuard)
@Controller('refunds')
export class RefundController {
  constructor(private readonly refundService: RefundService) {}

  @RequirePermissions('refunds:create')
  @Post()
  async createRefund(@Body() body: unknown, @Session() session: UserSession) {
    const parsed = CreateRefundSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Invalid refund request');
    }

    const { paymentId, amount, reason } = parsed.data;
    const userId = session.user.id;

    const amountInCents = Math.round(amount * 100);

    return this.refundService.createRefund(
      paymentId,
      userId,
      amountInCents,
      reason ?? null,
    );
  }
}
