import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  ReserveOrderSchema,
  AdjustOrderSchema,
  FinalizeOrderSchema,
} from './orders.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
@UseGuards(RbacGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('reserve')
  @RequirePermissions('orders:create')
  async reserveOrder(@Body() body: unknown, @Session() session: UserSession) {
    const parsed = ReserveOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new NotFoundException('Invalid reserve request');
    }

    const userId = session.user.id;
    return this.ordersService.reserveOrder(userId, parsed.data);
  }

  @Get('my')
  @RequirePermissions('orders:read')
  async listMyOrders(
    @Session() session: UserSession,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const take = limit ? parseInt(limit, 10) : 50;
    const skip = offset ? parseInt(offset, 10) : 0;
    return this.ordersService.listCustomerOrders(session.user.id, take, skip);
  }

  @Get('review/:id')
  @RequirePermissions('orders:read')
  async getOrderForReview(@Param('id') orderId: string) {
    return this.ordersService.getOrderForReview(orderId);
  }

  @Get(':id')
  @RequirePermissions('orders:read')
  async getOrder(
    @Param('id') orderId: string,
    @Session() session: UserSession,
  ) {
    const userId = session.user.id;
    return this.ordersService.getOrder(userId, orderId);
  }

  @Get()
  @RequirePermissions('orders:read')
  async listOrders(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const take = limit ? parseInt(limit, 10) : 50;
    const skip = offset ? parseInt(offset, 10) : 0;
    return this.ordersService.listOrders(take, skip);
  }

  @Patch(':id/adjust')
  @RequirePermissions('orders:update')
  async adjustOrder(
    @Param('id') orderId: string,
    @Body() body: unknown,
    @Session() session: UserSession,
  ) {
    const parsed = AdjustOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new NotFoundException('Invalid adjust request');
    }

    return this.ordersService.adjustOrder(orderId, parsed.data);
  }

  @Patch(':id/finalize')
  @RequirePermissions('orders:update')
  async finalizeOrder(
    @Param('id') orderId: string,
    @Body() body: unknown,
    @Session() session: UserSession,
  ) {
    const parsed = FinalizeOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new NotFoundException('Invalid finalize request');
    }

    return this.ordersService.finalizeOrder(orderId, parsed.data);
  }

  @Post(':id/cancel')
  @RequirePermissions('orders:cancel')
  async cancelOrder(
    @Param('id') orderId: string,
    @Session() session: UserSession,
  ) {
    const userId = session.user.id;
    return this.ordersService.cancelOrder(orderId, userId);
  }

  @Post(':id/checkout')
  @RequirePermissions('orders:create')
  async proceedToPayment(
    @Param('id') orderId: string,
    @Session() session: UserSession,
  ) {
    const userId = session.user.id;
    return this.ordersService.proceedToPayment(orderId, userId);
  }
}
