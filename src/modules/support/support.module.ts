import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { SupportController } from './support.controller.js';
import { SupportManagementController } from './support-management.controller.js';
import { SupportRepository } from './support.repository.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [DatabaseModule, RbacModule],
  controllers: [SupportController, SupportManagementController],
  providers: [SupportService, SupportRepository],
})
export class SupportModule {}
