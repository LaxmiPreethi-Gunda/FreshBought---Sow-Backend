import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  AdjustStockDto,
  LotsQuery,
  MovementsQuery,
  QualityCheckDto,
  RecallLotDto,
  ReceiveLotDto,
} from './dto/inventory.dto.js';
import { LotsService } from './lots.service.js';

@ApiTags('Inventory')
@UseGuards(RbacGuard)
@RequirePermissions('inventory:read')
@Controller('admin')
export class LotsController {
  constructor(private readonly lots: LotsService) {}

  @Get('lots')
  list(@Query() query: LotsQuery) {
    return this.lots.list(query);
  }

  @Get('lots/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.lots.get(id);
  }

  @Get('stock')
  stock() {
    return this.lots.stockByProduct();
  }

  @Get('inventory/movements')
  movements(@Query() query: MovementsQuery) {
    return this.lots.movements(query);
  }

  @Post('lots/receive')
  @RequirePermissions('inventory:create')
  receive(@Body() dto: ReceiveLotDto, @Session() session: UserSession) {
    return this.lots.receive(dto, session.user.id);
  }

  @Post('lots/:id/quality-check')
  @RequirePermissions('inventory:update')
  quality(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QualityCheckDto,
    @Session() session: UserSession,
  ) {
    return this.lots.qualityCheck(id, dto, session.user.id);
  }

  @Post('lots/:id/adjust')
  @RequirePermissions('inventory:update')
  adjust(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustStockDto,
    @Session() session: UserSession,
  ) {
    return this.lots.adjust(id, dto, session.user.id);
  }

  @Post('lots/:id/recall')
  @RequirePermissions('inventory:update')
  recall(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecallLotDto,
    @Session() session: UserSession,
  ) {
    return this.lots.recall(id, dto.reason, session.user.id);
  }
}
