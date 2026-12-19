import { Injectable } from '@nestjs/common';
import { RbacRepo } from './rbac-show-product.repository.js';

@Injectable()
export class RbacShowProductService {
      constructor(private readonly rbacRepo:RbacRepo){}

      async getProduct(){
            return await this.rbacRepo.getProduct()
      }
}
