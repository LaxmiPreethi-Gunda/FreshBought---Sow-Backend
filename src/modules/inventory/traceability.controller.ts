import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import { RecallQuery } from './dto/inventory.dto.js';
import { TraceabilityService } from './traceability.service.js';

@ApiTags('Traceability')
@UseGuards(RbacGuard)
@RequirePermissions('inventory:read')
@Controller('admin/traceability')
export class TraceabilityController {
  constructor(private readonly traceability: TraceabilityService) {}

  @Get('recall/:lotCode')
  @Header('Cache-Control', 'no-store')
  async recall(
    @Param('lotCode') lotCode: string,
    @Query() query: RecallQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (query.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="recall-${lotCode.replace(/[^A-Za-z0-9_-]/g, '_')}.csv"`,
      );
      return this.traceability.recallCsv(lotCode);
    }
    return this.traceability.recallLookup(lotCode);
  }

  @Get('orders/:orderId/lots')
  lotsForOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.traceability.lotsForOrder(orderId);
  }
}
