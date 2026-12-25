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
import { ExceptionsQuery, RaiseExceptionDto } from './dto/fulfilment.dto.js';
import { ExceptionsService } from './exceptions.service.js';

@ApiTags('Order exceptions')
@UseGuards(RbacGuard)
@RequirePermissions('orders:read')
@Controller('admin/exceptions')
export class ExceptionsController {
  constructor(private readonly exceptions: ExceptionsService) {}

  @Get()
  list(@Query() query: ExceptionsQuery) {
    return this.exceptions.list(query.status);
  }

  @Post(':orderId')
  @RequirePermissions('orders:update')
  raise(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RaiseExceptionDto,
    @Session() session: UserSession,
  ) {
    return this.exceptions.raise(orderId, dto, session.user.id);
  }

  @Patch(':id/resolve')
  @RequirePermissions('orders:update')
  resolve(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ) {
    return this.exceptions.resolve(id, session.user.id);
  }
}
