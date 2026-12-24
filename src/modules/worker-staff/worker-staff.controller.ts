import {
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Body,
  UseGuards,
} from '@nestjs/common';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  setWorkerStaffRoleSchema,
  workerStaffIdSchema,
  type WorkerStaffId,
  type WorkerStaffRole,
} from './worker-staff.schemas.js';
import { WorkerStaffService } from './worker-staff.service.js';

@Controller('workers/staff')
@UseGuards(RbacGuard)
export class WorkerStaffController {
  constructor(private readonly staff: WorkerStaffService) {}

  @Get()
  @RequirePermissions('roles:read')
  list() {
    return this.staff.list();
  }

  @Patch(':id/role')
  @RequirePermissions('roles:assign')
  setRole(
    @Param('id', { schema: workerStaffIdSchema }) userId: WorkerStaffId,
    @Body({ schema: setWorkerStaffRoleSchema })
    body: {
      role: WorkerStaffRole;
    },
  ) {
    return this.staff.setRole(userId, body.role);
  }

  @Delete(':id/role')
  @RequirePermissions('roles:remove')
  removeWorkerAccess(
    @Param('id', { schema: workerStaffIdSchema }) userId: WorkerStaffId,
  ) {
    return this.staff.removeWorkerAccess(userId);
  }
}
