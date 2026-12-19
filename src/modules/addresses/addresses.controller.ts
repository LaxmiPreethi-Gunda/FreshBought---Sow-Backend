import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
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

type AuthenticatedRequest = Request & { user: { id: string } };

@Controller('addresses')
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Post()
  addAddresses(
    @Body({ schema: addAddressesSchema }) body: AddAddresses,
    @Req() req: Request,
  ) {
    const userId = (req as AuthenticatedRequest).user.id;
    return this.addressesService.addAddresses(userId, body);
  }

  @Get()
  getAddresses(@Req() req: Request) {
    const userId = (req as AuthenticatedRequest).user.id;
    return this.addressesService.getAddresses(userId);
  }

  @Get('/:id')
  getAddressById(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Req() req: Request,
  ) {
    const userId = (req as AuthenticatedRequest).user.id;
    return this.addressesService.getAddressById(userId, addressId);
  }

  @Patch('/:id')
  updateAddress(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Body({ schema: updateAddressesSchema }) body: UpdateAddresses,
    @Req() req: Request,
  ) {
    const userId = (req as AuthenticatedRequest).user.id;
    return this.addressesService.updateAddress(userId, addressId, body);
  }

  @Delete('/:id')
  deleteAddressById(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Req() req: Request,
  ) {
    const userId = (req as AuthenticatedRequest).user.id;
    return this.addressesService.deleteAddressById(userId, addressId);
  }

  @Patch('/:id/default')
  setDefaultAddress(
    @Param('id', { schema: addressIdSchema }) addressId: AddressId,
    @Req() req: Request,
  ) {
    const userId = (req as AuthenticatedRequest).user.id;
    return this.addressesService.setDefaultAddress(userId, addressId);
  }
}
