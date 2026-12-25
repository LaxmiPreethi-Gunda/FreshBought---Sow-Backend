import { Module } from '@nestjs/common';
import { AuditService } from '../../lib/audit.service.js';
import { CatalogueModule } from '../catalogue/catalogue.module.js';
import { CatalogueAdminController } from './admin.controller.js';
import { CatalogueAdminService } from './admin.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { ConfigService } from '@nestjs/config';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
@Module({
  imports: [CatalogueModule, DatabaseModule],
  controllers: [CatalogueAdminController],
  providers: [
    CatalogueAdminService,
    AuditService,
    ConfigService,
    RbacGuard,
    RbacModule,
    RbacService,
    RbacRepository,
  ],
})
export class CatalogueAdminModule {}
