import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Session,
  UseGuards,
} from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  createSupportCaseSchema,
  createSupportMessageSchema,
  listSupportCasesQuerySchema,
  supportCaseIdSchema,
  type CreateSupportCase,
  type CreateSupportMessage,
  type ListSupportCasesQuery,
  type SupportCaseId,
} from './support.schemas.js';
import { SupportService } from './support.service.js';

@UseGuards(RbacGuard)
@Controller('support')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('cases')
  @RequirePermissions('support:create')
  createCase(
    @Session() session: UserSession,
    @Body({ schema: createSupportCaseSchema }) body: CreateSupportCase,
  ) {
    return this.supportService.createCase(session.user.id, body);
  }

  @Get('cases')
  @RequirePermissions('support:read')
  listCases(
    @Session() session: UserSession,
    @Query({ schema: listSupportCasesQuerySchema })
    query: ListSupportCasesQuery,
  ) {
    return this.supportService.listCases(session.user.id, query);
  }

  @Get('cases/:id')
  @RequirePermissions('support:read')
  getCaseById(
    @Param('id', { schema: supportCaseIdSchema }) caseId: SupportCaseId,
    @Session() session: UserSession,
  ) {
    return this.supportService.getCaseById(session.user.id, caseId);
  }

  @Post('cases/:id/messages')
  @RequirePermissions('support:create')
  addMessage(
    @Param('id', { schema: supportCaseIdSchema }) caseId: SupportCaseId,
    @Session() session: UserSession,
    @Body({ schema: createSupportMessageSchema }) body: CreateSupportMessage,
  ) {
    return this.supportService.addCustomerMessage(
      session.user.id,
      caseId,
      body,
    );
  }
}
