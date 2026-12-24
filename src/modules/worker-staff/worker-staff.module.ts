import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { WorkerStaffController } from './worker-staff.controller.js';
import { WorkerStaffRepository } from './worker-staff.repository.js';
import { WorkerStaffService } from './worker-staff.service.js';

@Module({
  imports: [DatabaseModule, RbacModule],
  controllers: [WorkerStaffController],
  providers: [WorkerStaffRepository, WorkerStaffService],
})
export class WorkerStaffModule {}
