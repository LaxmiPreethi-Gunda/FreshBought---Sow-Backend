import { Module } from '@nestjs/common';
import { CatalogueController } from './catalogue.controller.js';
import { CatalogueService } from './catalogue.service.js';
import { DatabaseModule } from '../../database/database.module.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { RbacService } from '../rbac/rbac.service.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
@Module({
  imports: [DatabaseModule],
  controllers: [CatalogueController],
  providers: [
    CatalogueService,
    RbacGuard,
    RbacModule,
    RbacService,
    RbacRepository,
  ],
  exports: [CatalogueService],
})
export class CatalogueModule {}
