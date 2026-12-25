import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  CancelOrderDto,
  OrdersQuery,
  PackOrderDto,
  PrepStatusDto,
  ProposeSubstitutionDto,
  WeighOrderDto,
} from './dto/fulfilment.dto.js';
import { ExceptionsService } from './exceptions.service.js';
import { FulfilmentService } from './fulfilment.service.js';
import { SubstitutionService } from './substitution.service.js';
import { RaiseExceptionDto } from './dto/fulfilment.dto.js';

@ApiTags('Fulfilment')
@UseGuards(RbacGuard)
@RequirePermissions('orders:read')
@Controller('admin/orders')
export class OrdersAdminController {
  constructor(
    private readonly fulfilment: FulfilmentService,
    private readonly substitution: SubstitutionService,
    private readonly exceptions: ExceptionsService,
  ) {}

  @Get()
  queue(@Query() query: OrdersQuery) {
    return this.fulfilment.queue(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.fulfilment.getOrder(id);
  }

  @Post(':id/accept')
  @RequirePermissions('orders:update')
  accept(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.accept(id, session.user.id);
  }

  @Post(':id/start-picking')
  @RequirePermissions('orders:update')
  startPicking(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.startPicking(id, session.user.id);
  }

  @Post(':id/items/:itemId/pick')
  @RequirePermissions('orders:update')
  pick(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.markPicked(id, itemId, session.user.id);
  }

  @Patch(':id/items/:itemId/prep')
  @RequirePermissions('orders:update')
  prep(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: PrepStatusDto,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.setPrepStatus(
      id,
      itemId,
      dto.prepStatus,
      session.user.id,
    );
  }

  @Post(':id/weigh')
  @RequirePermissions('orders:update')
  weigh(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WeighOrderDto,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.weigh(id, dto, session.user.id);
  }

  @Post(':id/pack')
  @RequirePermissions('orders:update')
  pack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PackOrderDto,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.pack(id, dto, session.user.id);
  }

  @Post(':id/ready')
  @RequirePermissions('orders:update')
  ready(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.markReady(id, session.user.id);
  }

  @Post(':id/cancel')
  @RequirePermissions('orders:update')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOrderDto,
    @Session() session: UserSession,
  ) {
    return this.fulfilment.cancelOrder(id, dto.reason, session.user.id);
  }

  @Post(':id/items/:itemId/substitute')
  @RequirePermissions('orders:update')
  substitute(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: ProposeSubstitutionDto,
    @Session() session: UserSession,
  ) {
    return this.substitution.propose(id, itemId, dto, session.user.id);
  }

  @Post(':id/exceptions')
  @RequirePermissions('orders:update')
  raiseException(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RaiseExceptionDto,
    @Session() session: UserSession,
  ) {
    return this.exceptions.raise(id, dto, session.user.id);
  }
}
