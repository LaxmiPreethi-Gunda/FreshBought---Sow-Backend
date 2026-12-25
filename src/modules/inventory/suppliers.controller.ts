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
import { CreateSupplierDto, UpdateSupplierDto } from './dto/inventory.dto.js';
import { SuppliersService } from './suppliers.service.js';

@ApiTags('Suppliers')
@UseGuards(RbacGuard)
@RequirePermissions('inventory:read')
@Controller('admin/suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  list() {
    return this.suppliers.list();
  }

  @Post()
  @RequirePermissions('inventory:create')
  create(@Body() dto: CreateSupplierDto, @Session() session: UserSession) {
    return this.suppliers.create(dto, session.user.id);
  }

  @Patch(':id')
  @RequirePermissions('inventory:update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
    @Session() session: UserSession,
  ) {
    return this.suppliers.update(id, dto, session.user.id);
  }
}
