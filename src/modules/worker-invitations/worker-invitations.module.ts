import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { createEmailSender } from '../../lib/mailer.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { WorkerInvitationsController } from './worker-invitations.controller.js';
import { WorkerInvitationsRepository } from './worker-invitations.repository.js';
import {
  WORKER_INVITATION_EMAIL_SENDER,
  WorkerInvitationsService,
} from './worker-invitations.service.js';

@Module({
  imports: [DatabaseModule, RbacModule],
  controllers: [WorkerInvitationsController],
  providers: [
    WorkerInvitationsRepository,
    WorkerInvitationsService,
    {
      provide: WORKER_INVITATION_EMAIL_SENDER,
      useFactory: () => createEmailSender(),
    },
  ],
})
export class WorkerInvitationsModule {}
