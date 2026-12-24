import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import type { WorkerInvitationRole } from './worker-invitations.schemas.js';

interface InviteRow extends QueryResultRow {
  invitation_id: string;
  email: string;
  role_name: WorkerInvitationRole;
  expires_at: Date;
  accepted_at: Date | null;
  created_at: Date;
}

export type WorkerInvitation = {
  invitation_id: string;
  email: string;
  role: WorkerInvitationRole;
  expires_at: Date;
  accepted_at: Date | null;
  created_at: Date;
  status: 'pending' | 'expired' | 'accepted';
};

function mapInvite(row: InviteRow): WorkerInvitation {
  const status = row.accepted_at
    ? 'accepted'
    : new Date(row.expires_at).getTime() <= Date.now()
      ? 'expired'
      : 'pending';
  return {
    invitation_id: row.invitation_id,
    email: row.email,
    role: row.role_name,
    expires_at: row.expires_at,
    accepted_at: row.accepted_at,
    created_at: row.created_at,
    status,
  };
}

@Injectable()
export class WorkerInvitationsRepository {
  constructor(private readonly db: DatabaseService) {}

  async create(input: {
    email: string;
    role: WorkerInvitationRole;
    tokenHash: string;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<WorkerInvitation> {
    return this.db.withTransaction(async (client) => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [input.email],
      );
      await client.query(
        `UPDATE employee_invitations
         SET expires_at = CURRENT_TIMESTAMP
         WHERE lower(email) = $1
           AND accepted_at IS NULL
           AND expires_at > CURRENT_TIMESTAMP`,
        [input.email],
      );

      const result = await client.query<InviteRow>(
        `INSERT INTO employee_invitations
           (email, role_id, token_hash, invited_by, expires_at)
         SELECT $1, role_id, $3, $4, $5
         FROM roles
         WHERE role_name = $2
         RETURNING invitation_id, email, expires_at, accepted_at, created_at`,
        [
          input.email,
          input.role,
          input.tokenHash,
          input.invitedBy,
          input.expiresAt,
        ],
      );
      const row = result.rows[0];
      if (!row) throw new NotFoundException('Worker role not found');
      return mapInvite({ ...row, role_name: input.role });
    });
  }

  async list(): Promise<WorkerInvitation[]> {
    const result = await this.db.query<InviteRow>(
      `SELECT i.invitation_id, i.email, r.role_name, i.expires_at,
         i.accepted_at, i.created_at
       FROM employee_invitations i
       JOIN roles r ON r.role_id = i.role_id
       ORDER BY i.created_at DESC
       LIMIT 100`,
    );
    return result.rows.map(mapInvite);
  }

  async getValidByTokenHash(tokenHash: string): Promise<InviteRow> {
    const result = await this.db.query<InviteRow>(
      `SELECT i.invitation_id, i.email, r.role_name, i.expires_at,
         i.accepted_at, i.created_at
       FROM employee_invitations i
       JOIN roles r ON r.role_id = i.role_id
       WHERE i.token_hash = $1
         AND i.accepted_at IS NULL
         AND i.expires_at > CURRENT_TIMESTAMP`,
      [tokenHash],
    );
    const row = result.rows[0];
    if (!row)
      throw new NotFoundException('This invitation is invalid or has expired.');
    return row;
  }

  async accept(input: {
    tokenHash: string;
    userId: string;
    email: string;
    emailVerified: boolean;
  }): Promise<WorkerInvitationRole> {
    if (!input.emailVerified) {
      throw new BadRequestException(
        'Verify your email before accepting this invitation.',
      );
    }

    return this.db.withTransaction(async (client) => {
      const result = await client.query<InviteRow & { role_id: string }>(
        `SELECT i.invitation_id, i.email, i.role_id, r.role_name, i.expires_at,
           i.accepted_at, i.created_at
         FROM employee_invitations i
         JOIN roles r ON r.role_id = i.role_id
         WHERE i.token_hash = $1
         FOR UPDATE OF i`,
        [input.tokenHash],
      );
      const invite = result.rows[0];
      if (
        !invite ||
        invite.accepted_at ||
        new Date(invite.expires_at) <= new Date()
      ) {
        throw new NotFoundException(
          'This invitation is invalid, expired, or already used.',
        );
      }
      if (invite.email.toLowerCase() !== input.email.toLowerCase()) {
        throw new BadRequestException(
          'Sign in with the email address this invitation was sent to.',
        );
      }

      await client.query(
        `INSERT INTO user_roles (user_id, role_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [input.userId, invite.role_id],
      );
      await client.query(
        `UPDATE employee_invitations
         SET accepted_at = CURRENT_TIMESTAMP
         WHERE invitation_id = $1`,
        [invite.invitation_id],
      );
      return invite.role_name;
    });
  }

  async expire(invitationId: string): Promise<void> {
    const result = await this.db.query(
      `UPDATE employee_invitations SET expires_at = CURRENT_TIMESTAMP
       WHERE invitation_id = $1 AND accepted_at IS NULL`,
      [invitationId],
    );
    if (!result.rowCount)
      throw new ConflictException('Invitation could not be expired.');
  }
}
