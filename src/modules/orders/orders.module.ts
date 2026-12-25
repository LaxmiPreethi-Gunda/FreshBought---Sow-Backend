import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { OrdersRepository } from './orders.repository.js';
import { CartModule } from '../cart/cart.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
import { PaymentsService } from '../payments/payments.service.js';
import { ConfigService } from '@nestjs/config';
import { PaymentRepository } from '../payments/payment.repository.js';
@Module({
  imports: [DatabaseModule, CartModule, PaymentsModule, ReservationsModule],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrdersRepository,
    RbacGuard,
    RbacModule,
    RbacService,
    RbacRepository,
    PaymentsService,
    ConfigService,
    PaymentRepository,
  ],
  exports: [OrdersService, OrdersRepository],
})
export class OrdersModule {}
