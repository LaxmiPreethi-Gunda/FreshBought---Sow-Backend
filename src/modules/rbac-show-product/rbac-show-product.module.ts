import { Module } from '@nestjs/common';
import { RbacShowProductController } from './rbac-show-product.controller.js';
import { RbacShowProductService } from './rbac-show-product.service.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacShowProductRepository } from './rbac-show-product.repository.js';

@Module({
  imports: [DatabaseModule],
  controllers: [RbacShowProductController],
  providers: [
    RbacShowProductService,
    RbacGuard,
    RbacService,
    RbacRepository,
    RbacShowProductRepository,
  ],
})
export class RbacShowProductModule {}
