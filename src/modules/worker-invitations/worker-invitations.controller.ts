import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  acceptWorkerInvitationSchema,
  createWorkerInvitationSchema,
  inviteTokenSchema,
  type CreateWorkerInvitation,
} from './worker-invitations.schemas.js';
import { WorkerInvitationsService } from './worker-invitations.service.js';

@Controller('workers/invitations')
export class WorkerInvitationsController {
  constructor(private readonly invitations: WorkerInvitationsService) {}

  @Post()
  @UseGuards(RbacGuard)
  @RequirePermissions('roles:assign')
  create(
    @Session() session: UserSession,
    @Body({ schema: createWorkerInvitationSchema })
    body: CreateWorkerInvitation,
  ) {
    return this.invitations.create(body, session.user.id);
  }

  @Get()
  @UseGuards(RbacGuard)
  @RequirePermissions('roles:assign')
  list() {
    return this.invitations.list();
  }

  @Get('lookup/:token')
  @AllowAnonymous()
  lookup(@Param('token', { schema: inviteTokenSchema }) token: string) {
    return this.invitations.lookup(token);
  }

  @Post('accept')
  accept(
    @Session() session: UserSession,
    @Body({ schema: acceptWorkerInvitationSchema }) body: { token: string },
  ) {
    return this.invitations.accept({
      token: body.token,
      userId: session.user.id,
      email: session.user.email,
      emailVerified: session.user.emailVerified,
    });
  }
}
