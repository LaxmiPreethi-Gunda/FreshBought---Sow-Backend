import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Session,
  UseGuards,
} from '@nestjs/common';
import {
  addAddressesSchema,
  addressIdSchema,
  type AddressId,
  type AddAddresses,
  type UpdateAddresses,
  updateAddressesSchema,
} from './addresses.schema.js';
import { type Request } from 'express';
import { AddressesService } from './addresses.service.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import { type  UserSession } from '@thallesp/nestjs-better-auth';

type AuthenticatedRequest = Request & { user: { id: string } };

@UseGuards(RbacGuard)
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Post()
  @RequirePermissions('addresses:create')
  addAddresses(
    @Body({ schema: addAddressesSchema }) body: AddAddresses,
    @Req() req: Request,
    @Session() session: UserSession
  ) {
    const userId = session.user.id;
    return this.addressesService.addAddresses(userId, body);
  }

  @Get()
  @RequirePermissions('addresses:read')
  getAddresses(
    @Req() req: Request,
    @Session() session: UserSession
) {
    const userId = session.user.id;
    return this.addressesService.getAddresses(userId);
  }

  @Get('/:id')
  @RequirePermissions('addresses:read')
  getAddressById(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Req() req: Request,
    @Session() session: UserSession
  ) {
    const userId = session.user.id;
    return this.addressesService.getAddressById(userId, addressId);
  }

  @Patch('/:id')
  @RequirePermissions('addresses:update')
  updateAddress(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Body({ schema: updateAddressesSchema }) body: UpdateAddresses,
    @Req() req: Request,
    @Session() session: UserSession
  ) {
    const userId = session.user.id;
    return this.addressesService.updateAddress(userId, addressId, body);
  }

  @Delete('/:id')
  @RequirePermissions('addresses:delete')
  deleteAddressById(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Req() req: Request,
    @Session() session: UserSession
  ) {
    const userId = session.user.id;
    return this.addressesService.deleteAddressById(userId, addressId);
  }

  @Patch('/:id/default')
  @RequirePermissions('addresses:update')
  setDefaultAddress(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Req() req: Request,
    @Session() session: UserSession
  ) {
    const userId = session.user.id;
    return this.addressesService.setDefaultAddress(userId, addressId);
  }
}
