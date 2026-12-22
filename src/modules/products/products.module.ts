import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
import { RbacService } from '../rbac/rbac.service.js';
import { ProductsController } from './products.controller.js';
import { ProductsRepository } from './products.repository.js';
import { ProductsService } from './products.service.js';
import { PublicProductsController } from './public-products.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [ProductsController, PublicProductsController],
  providers: [
    ProductsService,
    ProductsRepository,
    RbacGuard,
    RbacRepository,
    RbacService,
  ],
})
export class ProductsModule {}
