import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  CreatePurchaseOrderDto,
  UpdatePurchaseOrderStatusDto,
} from './dto/inventory.dto.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';

@ApiTags('Purchase orders')
@UseGuards(RbacGuard)
@RequirePermissions('inventory:read')
@Controller('admin/purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly purchaseOrders: PurchaseOrdersService) {}

  @Get() list() {
    return this.purchaseOrders.list();
  }

  @Get(':id') get(@Param('id', ParseUUIDPipe) id: string) {
    return this.purchaseOrders.get(id);
  }

  @Post()
  @RequirePermissions('inventory:create')
  create(@Body() dto: CreatePurchaseOrderDto, @Session() session: UserSession) {
    return this.purchaseOrders.create(dto, session.user.id);
  }

  @Patch(':id/status')
  @RequirePermissions('inventory:update')
  status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePurchaseOrderStatusDto,
    @Session() session: UserSession,
  ) {
    return this.purchaseOrders.changeStatus(id, dto.status, session.user.id);
  }
}
