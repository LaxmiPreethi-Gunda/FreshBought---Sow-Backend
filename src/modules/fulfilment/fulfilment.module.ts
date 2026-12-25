import { Module } from '@nestjs/common';
import { AuditService } from '../../lib/audit.service.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { ExceptionsController } from './exceptions.controller.js';
import { ExceptionsService } from './exceptions.service.js';
import { FulfilmentService } from './fulfilment.service.js';
import { OrderStateService } from './order-state.service.js';
import { OrdersAdminController } from './orders-admin.controller.js';
import { OrdersCustomerController } from './orders-customer.controller.js';
import { SubstitutionService } from './substitution.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';

@Module({
  imports: [ReservationsModule, DatabaseModule],
  controllers: [
    OrdersAdminController,
    ExceptionsController,
    OrdersCustomerController,
  ],
  providers: [
    OrderStateService,
    FulfilmentService,
    SubstitutionService,
    ExceptionsService,
    AuditService,
    RbacGuard,
    RbacModule,
    RbacService,
    RbacRepository,
  ],
  exports: [OrderStateService, FulfilmentService],
})
export class FulfilmentModule {}
