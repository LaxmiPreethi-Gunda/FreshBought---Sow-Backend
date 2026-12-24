import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { AddressesController } from './addresses.controller.js';
import { AddressesService } from './addresses.service.js';
import { AddressesRepository } from './addresses.repository.js';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RbacRepository } from '../rbac/rbac.repository.js';
import { RbacService } from '../rbac/rbac.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AddressesController],
  providers: [
    AddressesService,
    AddressesRepository,
    RbacGuard,
    RbacRepository,
    RbacService,
  ],
})
export class AddressesModule {}
