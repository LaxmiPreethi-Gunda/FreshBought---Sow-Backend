import { Module } from '@nestjs/common';
import { AuditService } from '../../lib/audit.service.js';
import { LotsController } from './lots.controller.js';
import { LotsService } from './lots.service.js';
import { PurchaseOrdersController } from './purchase-orders.controller.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';
import { SuppliersController } from './suppliers.controller.js';
import { SuppliersService } from './suppliers.service.js';
import { TraceabilityController } from './traceability.controller.js';
import { TraceabilityService } from './traceability.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';

@Module({
  imports: [DatabaseModule],
  controllers: [
    SuppliersController,
    PurchaseOrdersController,
    LotsController,
    TraceabilityController,
  ],
  providers: [
    SuppliersService,
    PurchaseOrdersService,
    LotsService,
    TraceabilityService,
    AuditService,
    RbacGuard,
    RbacModule,
    RbacService,
    RbacRepository,
  ],
  exports: [LotsService, TraceabilityService],
})
export class InventoryModule {}
