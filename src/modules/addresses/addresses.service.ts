import { Injectable } from '@nestjs/common';
import type {
  AddAddresses,
  AddressId,
  UpdateAddresses,
} from './addresses.schema.js';
import { AddressesRepository } from './addresses.repository.js';

@Injectable()
export class AddressesService {
  constructor(private readonly addressesRepository: AddressesRepository) {}

  addAddresses(userId: string, body: AddAddresses) {
    return this.addressesRepository.addAddresses(userId, body);
  }

  getAddresses(userId: string) {
    return this.addressesRepository.getAddresses(userId);
  }

  getAddressById(userId: string, addressId: AddressId) {
    return this.addressesRepository.getAddressById(userId, addressId);
  }

  updateAddress(userId: string, addressId: AddressId, body: UpdateAddresses) {
    return this.addressesRepository.updateAddress(userId, addressId, body);
  }

  deleteAddressById(userId: string, addressId: AddressId) {
    return this.addressesRepository.deleteAddressById(userId, addressId);
  }

  setDefaultAddress(userId: string, addressId: AddressId) {
    return this.addressesRepository.setDefaultAddress(userId, addressId);
  }
}
