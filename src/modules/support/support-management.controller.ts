import {
  Body,
  Controller,
  Delete,
  Param,
  Patch,
  Post,
  Session,
  UseGuards,
} from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  createSupportMessageSchema,
  supportCaseIdSchema,
  updateSupportCaseSchema,
  type CreateSupportMessage,
  type SupportCaseId,
  type UpdateSupportCase,
} from './support.schemas.js';
import { SupportService } from './support.service.js';

@UseGuards(RbacGuard)
@Controller('support/manage')
export class SupportManagementController {
  constructor(private readonly supportService: SupportService) {}

  @Patch('cases/:id')
  @RequirePermissions('support:update')
  updateCase(
    @Param('id', { schema: supportCaseIdSchema }) caseId: SupportCaseId,
    @Body({ schema: updateSupportCaseSchema }) body: UpdateSupportCase,
  ) {
    return this.supportService.updateCase(caseId, body);
  }

  @Post('cases/:id/messages')
  @RequirePermissions('support:update')
  addMessage(
    @Param('id', { schema: supportCaseIdSchema }) caseId: SupportCaseId,
    @Session() session: UserSession,
    @Body({ schema: createSupportMessageSchema }) body: CreateSupportMessage,
  ) {
    return this.supportService.addStaffMessage(session.user.id, caseId, body);
  }

  @Delete('cases/:id')
  @RequirePermissions('support:delete')
  deleteCase(
    @Param('id', { schema: supportCaseIdSchema }) caseId: SupportCaseId,
  ) {
    return this.supportService.deleteCase(caseId);
  }
}
