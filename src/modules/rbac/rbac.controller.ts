import { Body, Controller, Delete, Post, UseGuards } from '@nestjs/common';
import { RbacService } from './rbac.service.js';
import { RbacGuard } from './rbac.guard.js';
import { RequirePermissions } from './require-permissions.decorator.js';
import {
  type Roles,
  RolesSchema,
  type EmailSchema,
  emailSchema,
} from './types/controller.types.js';

@Controller('rbac/admin')
@UseGuards(RbacGuard)
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @RequirePermissions('roles:assign')
  @Post()
  async assignRole(@Body({ schema: RolesSchema }) body: Roles) {
    await this.rbacService.assignRoles(body);
  }

  @RequirePermissions('roles:delete')
  @Delete()
  async removeRole(@Body({ schema: RolesSchema }) body: Roles) {
    await this.rbacService.removeRole(body);
  }
  @RequirePermissions('roles:read')
  @Post()
  async getUserRoles(@Body({ schema: emailSchema }) email: EmailSchema) {
    return await this.rbacService.getUserRoles(email);
  }
}
