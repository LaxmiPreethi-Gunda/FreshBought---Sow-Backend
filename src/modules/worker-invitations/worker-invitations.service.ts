import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { buildWorkerInvitationEmail } from '../../lib/auth-templates.js';
import type { EmailSender } from '../../lib/mailer.js';
import type { CreateWorkerInvitation } from './worker-invitations.schemas.js';
import { WorkerInvitationsRepository } from './worker-invitations.repository.js';

const INVITATION_LIFETIME_HOURS = 48;
export const WORKER_INVITATION_EMAIL_SENDER = 'WORKER_INVITATION_EMAIL_SENDER';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class WorkerInvitationsService {
  constructor(
    private readonly repository: WorkerInvitationsRepository,
    @Inject(WORKER_INVITATION_EMAIL_SENDER)
    private readonly emailSender: EmailSender,
  ) {}

  async create(input: CreateWorkerInvitation, invitedBy: string) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Date.now() + INVITATION_LIFETIME_HOURS * 60 * 60 * 1000,
    );
    const invitation = await this.repository.create({
      email: input.email.toLowerCase(),
      role: input.role,
      tokenHash: hashToken(token),
      invitedBy,
      expiresAt,
    });

    const workerPortalUrl = (
      process.env.WORKER_PORTAL_URL ?? 'http://localhost:3001'
    ).replace(/\/$/, '');
    const url = `${workerPortalUrl}/invite/${encodeURIComponent(token)}`;
    try {
      await this.emailSender.send({
        to: invitation.email,
        ...buildWorkerInvitationEmail({
          role: invitation.role,
          url,
          expiresInHours: INVITATION_LIFETIME_HOURS,
        }),
      });
    } catch {
      await this.repository.expire(invitation.invitation_id);
      throw new ServiceUnavailableException(
        'The invitation could not be emailed. Check the backend email configuration and try again.',
      );
    }
    return invitation;
  }

  list() {
    return this.repository.list();
  }

  async lookup(token: string) {
    const invitation = await this.repository.getValidByTokenHash(
      hashToken(token),
    );
    return {
      email: invitation.email,
      role: invitation.role_name,
      expires_at: invitation.expires_at,
    };
  }

  accept(input: {
    token: string;
    userId: string;
    email: string;
    emailVerified: boolean;
  }) {
    if (!input.email)
      throw new BadRequestException(
        'An authenticated email address is required.',
      );
    return this.repository.accept({
      tokenHash: hashToken(input.token),
      userId: input.userId,
      email: input.email,
      emailVerified: input.emailVerified,
    });
  }
}
