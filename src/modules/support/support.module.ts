import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
import { RbacService } from '../rbac/rbac.service.js';
import { SupportController } from './support.controller.js';
import { SupportManagementController } from './support-management.controller.js';
import { SupportRepository } from './support.repository.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [SupportController, SupportManagementController],
  providers: [
    SupportService,
    SupportRepository,
    RbacGuard,
    RbacRepository,
    RbacService,
  ],
})
export class SupportModule {}
