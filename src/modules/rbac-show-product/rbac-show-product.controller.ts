import { Controller, Get, Post , Delete, UseGuards} from '@nestjs/common';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacShowProductService } from './rbac-show-product.service.js';

@Controller('rbac-show-product')
export class RbacShowProductController {
    constructor(private readonly rbacService:RbacShowProductService){}
  @Get()
  @UseGuards(RbacGuard)
  @RequirePermissions('products:read')
  async getProducts() {
   return await this.rbacService.getProduct()
  }

  @Post()
  @UseGuards(RbacGuard)
  @RequirePermissions('products:create')
  createProduct() {

    return 'Product created';
  }

  @Delete(':id')
  @UseGuards(RbacGuard)
  @RequirePermissions('products:delete')
  deleteProduct() {
    return 'Product deleted';
  }

}
