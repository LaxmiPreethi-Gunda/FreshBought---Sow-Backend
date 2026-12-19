import { Injectable } from '@nestjs/common';
import { RbacShowProductRepository } from './rbac-show-product.repository.js';

@Injectable()
export class RbacShowProductService {
  constructor(private readonly rbacRepo: RbacShowProductRepository) {}

  async getProduct() {
    return await this.rbacRepo.getProduct();
  }
}
