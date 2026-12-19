import { Module } from '@nestjs/common';
import { RbacService } from './rbac.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacRepository } from './rbac.repository.js';
import { RbacGuard } from './rbac.guard.js';
import { RequirePermissions } from './require-permissions.decorator.js';

@Module({
  imports: [DatabaseModule],
  providers: [RbacService, RbacRepository, RbacGuard],
  exports: [RbacService, RbacGuard],
})
export class RbacModule {}
