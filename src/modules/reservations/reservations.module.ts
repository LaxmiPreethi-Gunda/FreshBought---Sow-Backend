import { Module } from '@nestjs/common';
import { ReservationsController } from './reservations.controller.js';
import { ReservationsService } from './reservations.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';

@Module({
  imports: [DatabaseModule],
  controllers: [ReservationsController],
  providers: [
    ReservationsService,
    RbacGuard,
    RbacModule,
    RbacService,
    RbacRepository,
  ],
  exports: [ReservationsService],
})
export class ReservationsModule {}
