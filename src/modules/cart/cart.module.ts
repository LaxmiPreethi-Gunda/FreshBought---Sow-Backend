import { Module } from '@nestjs/common';
import { CartController } from './cart.controller.js';
import { CartRepository } from './cart.repository.js';
import { CartService } from './cart.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';

@Module({
  imports: [DatabaseModule],
  controllers: [CartController],
  providers: [
    CartService,
    CartRepository,
    RbacGuard,
    RbacModule,
    RbacService,
    RbacRepository,
  ],
  exports: [CartService, CartRepository],
})
export class CartModule {}
