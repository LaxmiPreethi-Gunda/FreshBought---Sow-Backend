import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import type {
  CreateSupportCase,
  CreateSupportMessage,
  ListSupportCasesQuery,
  SupportCasePriority,
  SupportCaseStatus,
  SupportCaseType,
  UpdateSupportCase,
} from './support.schemas.js';

interface SupportCaseRow extends QueryResultRow {
  support_case_id: string;
  case_number: string;
  user_id: string;
  user_email: string;
  user_name: string;
  order_id: string | null;
  order_number: string | null;
  assigned_staff_id: string | null;
  assigned_staff_name: string | null;
  case_type: SupportCaseType;
  priority: SupportCasePriority;
  subject: string;
  description: string;
  case_status: SupportCaseStatus;
  resolution: string | null;
  opened_at: Date | null;
  resolved_at: Date | null;
  updated_at: Date | null;
  message_count: number;
}

interface SupportMessageRow extends QueryResultRow {
  message_id: string;
  support_case_id: string;
  sender_user_id: string | null;
  sender_name: string | null;
  sender_email: string | null;
  message: string;
  attachment_url: string | null;
  sent_at: Date | null;
}

interface LockedCaseRow extends QueryResultRow {
  support_case_id: string;
  user_id: string;
  case_status: SupportCaseStatus;
}

export interface SupportCase {
  support_case_id: string;
  case_number: string;
  user_id: string;
  user_email: string;
  user_name: string;
  order_id: string | null;
  order_number: string | null;
  assigned_staff_id: string | null;
  assigned_staff_name: string | null;
  case_type: SupportCaseType;
  priority: SupportCasePriority;
  subject: string;
  description: string;
  case_status: SupportCaseStatus;
  resolution: string | null;
  opened_at: Date | null;
  resolved_at: Date | null;
  updated_at: Date | null;
  message_count: number;
}

export interface SupportCaseMessage {
  message_id: string;
  support_case_id: string;
  sender_user_id: string | null;
  sender_name: string | null;
  sender_email: string | null;
  message: string;
  attachment_url: string | null;
  sent_at: Date | null;
}

export interface SupportCaseDetails extends SupportCase {
  messages: SupportCaseMessage[];
}

export interface SupportCaseListResult {
  items: SupportCase[];
  total: number;
}

export interface AddSupportMessageResult {
  message: SupportCaseMessage;
  case_status: SupportCaseStatus;
}

const caseSelectColumns = `
  sc.support_case_id,
  sc.case_number,
  sc.user_id,
  u.email AS user_email,
  u.full_name AS user_name,
  sc.order_id,
  o.order_number,
  sc.assigned_staff_id,
  staff.full_name AS assigned_staff_name,
  sc.case_type,
  sc.priority,
  sc.subject,
  sc.description,
  sc.case_status,
  sc.resolution,
  sc.opened_at,
  sc.resolved_at,
  sc.updated_at,
  (
    SELECT (CASE WHEN LENGTH(BTRIM(sc.description)) > 0 THEN 1 ELSE 0 END + COUNT(*))::int
    FROM support_case_messages scm
    WHERE scm.support_case_id = sc.support_case_id
  ) AS message_count
`;

const caseJoinsWithoutFrom = `
  JOIN users u ON u.id = sc.user_id
  LEFT JOIN orders o ON o.order_id = sc.order_id
  LEFT JOIN users staff ON staff.id = sc.assigned_staff_id
`;

const caseJoins = `
  FROM support_cases sc
  ${caseJoinsWithoutFrom}
`;

const messageSelectColumns = `
  m.message_id,
  m.support_case_id,
  m.sender_user_id,
  u.full_name AS sender_name,
  u.email AS sender_email,
  m.message,
  m.attachment_url,
  m.sent_at
`;

const messageJoins = `
  FROM support_case_messages m
  LEFT JOIN users u ON u.id = m.sender_user_id
`;

function mapSupportCase(row: SupportCaseRow): SupportCase {
  return {
    support_case_id: row.support_case_id,
    case_number: row.case_number,
    user_id: row.user_id,
    user_email: row.user_email,
    user_name: row.user_name,
    order_id: row.order_id,
    order_number: row.order_number,
    assigned_staff_id: row.assigned_staff_id,
    assigned_staff_name: row.assigned_staff_name,
    case_type: row.case_type,
    priority: row.priority,
    subject: row.subject,
    description: row.description,
    case_status: row.case_status,
    resolution: row.resolution,
    opened_at: row.opened_at,
    resolved_at: row.resolved_at,
    updated_at: row.updated_at,
    message_count: Number(row.message_count ?? 0),
  };
}

function mapSupportMessage(row: SupportMessageRow): SupportCaseMessage {
  return {
    message_id: row.message_id,
    support_case_id: row.support_case_id,
    sender_user_id: row.sender_user_id,
    sender_name: row.sender_name,
    sender_email: row.sender_email,
    message: row.message,
    attachment_url: row.attachment_url,
    sent_at: row.sent_at,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

function escapeLike(value: string): string {
  return value
    .replaceAll('!', '!!')
    .replaceAll('%', '!%')
    .replaceAll('_', '!_');
}

export function generateCaseNumber(now: Date = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  const suffix = randomBytes(5).toString('hex').toUpperCase();
  return `SC-${date}-${suffix}`;
}

@Injectable()
export class SupportRepository {
  constructor(private readonly db: DatabaseService) {}

  async createCase(
    userId: string,
    body: CreateSupportCase,
  ): Promise<SupportCase> {
    if (body.order_id) {
      const orderResult = await this.db.query(
        'SELECT order_id FROM orders WHERE order_id = $1 AND user_id = $2',
        [body.order_id, userId],
      );
      if (orderResult.rowCount === 0) {
        throw new NotFoundException('Order not found');
      }
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const caseNumber = generateCaseNumber();
      try {
        const result = await this.db.query<SupportCaseRow>(
          `WITH sc AS (
            INSERT INTO support_cases (
              case_number,
              user_id,
              order_id,
              case_type,
              subject,
              description
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
          )
          SELECT ${caseSelectColumns}
          FROM sc
          ${caseJoinsWithoutFrom}`,
          [
            caseNumber,
            userId,
            body.order_id ?? null,
            body.case_type,
            body.subject,
            body.description,
          ],
        );
        const row = result.rows[0];
        if (!row) {
          throw new NotFoundException('User not found');
        }
        return mapSupportCase(row);
      } catch (error) {
        if (isUniqueViolation(error) && attempt < maxAttempts) {
          continue;
        }
        if (isUniqueViolation(error)) {
          throw new ConflictException(
            'Could not create a unique support case number',
          );
        }
        throw error;
      }
    }

    throw new ConflictException(
      'Could not create a unique support case number',
    );
  }

  async listCases(
    userId: string,
    canManage: boolean,
    query: ListSupportCasesQuery,
  ): Promise<SupportCaseListResult> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (!canManage) {
      values.push(userId);
      conditions.push(`sc.user_id = $${values.length}`);
    }
    if (query.status) {
      values.push(query.status);
      conditions.push(`sc.case_status = $${values.length}`);
    }
    if (query.case_type) {
      values.push(query.case_type);
      conditions.push(`sc.case_type = $${values.length}`);
    }
    if (query.priority) {
      values.push(query.priority);
      conditions.push(`sc.priority = $${values.length}`);
    }
    if (query.assigned_staff_id) {
      values.push(query.assigned_staff_id);
      conditions.push(`sc.assigned_staff_id = $${values.length}`);
    }
    if (query.order_id) {
      values.push(query.order_id);
      conditions.push(`sc.order_id = $${values.length}`);
    }
    if (query.q) {
      values.push(`%${escapeLike(query.q)}%`);
      const pattern = `$${values.length}`;
      conditions.push(
        `(sc.case_number ILIKE ${pattern} ESCAPE '!' OR sc.subject ILIKE ${pattern} ESCAPE '!' OR sc.description ILIKE ${pattern} ESCAPE '!')`,
      );
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await this.db.query<{ total: number } & QueryResultRow>(
      `SELECT COUNT(*)::int AS total FROM support_cases sc ${where}`,
      values,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const limitParam = `$${values.length + 1}`;
    const offsetParam = `$${values.length + 2}`;
    const result = await this.db.query<SupportCaseRow>(
      `SELECT ${caseSelectColumns}
       ${caseJoins}
       ${where}
       ORDER BY sc.updated_at DESC NULLS LAST, sc.opened_at DESC NULLS LAST
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      [...values, query.limit, query.offset],
    );

    return {
      items: result.rows.map(mapSupportCase),
      total,
    };
  }

  async getCaseById(
    userId: string,
    caseId: string,
    canManage: boolean,
  ): Promise<SupportCaseDetails> {
    const params = canManage ? [caseId] : [caseId, userId];
    const ownerFilter = canManage ? '' : ' AND sc.user_id = $2';
    const result = await this.db.query<SupportCaseRow>(
      `SELECT ${caseSelectColumns}
       ${caseJoins}
       WHERE sc.support_case_id = $1${ownerFilter}`,
      params,
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Support case not found');
    }

    const messages = await this.getMessages(caseId);
    if (row.description.trim()) {
      messages.unshift({
        message_id: `opening-${row.support_case_id}`,
        support_case_id: row.support_case_id,
        sender_user_id: row.user_id,
        sender_name: row.user_name,
        sender_email: row.user_email,
        message: row.description,
        attachment_url: null,
        sent_at: row.opened_at,
      });
    }
    return {
      ...mapSupportCase(row),
      messages,
    };
  }

  async addMessage(
    userId: string,
    caseId: string,
    body: CreateSupportMessage,
    canManage: boolean,
  ): Promise<AddSupportMessageResult> {
    return this.db.withTransaction(async (client) => {
      const caseResult = await client.query<LockedCaseRow>(
        `SELECT support_case_id, user_id, case_status
         FROM support_cases
         WHERE support_case_id = $1${canManage ? '' : ' AND user_id = $2'}
         FOR UPDATE`,
        canManage ? [caseId] : [caseId, userId],
      );
      const supportCase = caseResult.rows[0];
      if (!supportCase) {
        throw new NotFoundException('Support case not found');
      }
      if (supportCase.case_status === 'closed') {
        throw new BadRequestException('Support case is closed');
      }

      let nextStatus = supportCase.case_status;
      if (canManage) {
        if (nextStatus === 'open' || nextStatus === 'resolved') {
          nextStatus = 'in_progress';
        }
      } else if (nextStatus === 'resolved') {
        nextStatus = 'open';
      } else if (nextStatus === 'waiting_for_customer') {
        nextStatus = 'in_progress';
      }

      const messageResult = await client.query<SupportMessageRow>(
        `WITH m AS (
          INSERT INTO support_case_messages (
            support_case_id,
            sender_user_id,
            message,
            attachment_url
          )
          VALUES ($1, $2, $3, $4)
          RETURNING *
        )
        SELECT ${messageSelectColumns}
        FROM m
        LEFT JOIN users u ON u.id = m.sender_user_id`,
        [caseId, userId, body.message, body.attachment_url ?? null],
      );
      const messageRow = messageResult.rows[0];
      if (!messageRow) {
        throw new InternalServerErrorException(
          'Failed to create support message',
        );
      }

      await client.query(
        `UPDATE support_cases
         SET case_status = $1::varchar,
             resolved_at = CASE
               WHEN $1::varchar IN ('resolved', 'closed')
                 THEN COALESCE(resolved_at, CURRENT_TIMESTAMP)
               ELSE NULL
             END,
             updated_at = CURRENT_TIMESTAMP
         WHERE support_case_id = $2`,
        [nextStatus, caseId],
      );

      return {
        message: mapSupportMessage(messageRow),
        case_status: nextStatus,
      };
    });
  }

  async updateCase(
    caseId: string,
    body: UpdateSupportCase,
  ): Promise<SupportCase> {
    const editableFields = [
      'case_status',
      'priority',
      'assigned_staff_id',
      'resolution',
    ] as const;
    const fields = editableFields.filter((field) => body[field] !== undefined);
    if (fields.length === 0) {
      throw new BadRequestException('At least one field is required');
    }

    if (body.assigned_staff_id) {
      const isAgent = await this.isSupportAgent(body.assigned_staff_id);
      if (!isAgent) {
        throw new BadRequestException(
          'Assigned staff member must have support update permission',
        );
      }
    }

    const values: unknown[] = [];
    const assignments: string[] = [];
    for (const field of fields) {
      values.push(body[field]);
      assignments.push(`${field} = $${values.length}`);
    }

    if (body.case_status !== undefined) {
      if (body.case_status === 'resolved' || body.case_status === 'closed') {
        assignments.push(
          'resolved_at = COALESCE(resolved_at, CURRENT_TIMESTAMP)',
        );
      } else {
        assignments.push('resolved_at = NULL');
      }
    }
    assignments.push('updated_at = CURRENT_TIMESTAMP');

    values.push(caseId);
    const caseIdParam = `$${values.length}`;

    const result = await this.db.query<SupportCaseRow>(
      `WITH sc AS (
        UPDATE support_cases
        SET ${assignments.join(', ')}
        WHERE support_case_id = ${caseIdParam}
        RETURNING *
      )
      SELECT ${caseSelectColumns}
      FROM sc
      ${caseJoinsWithoutFrom}`,
      values,
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Support case not found');
    }
    return mapSupportCase(row);
  }

  async deleteCase(
    caseId: string,
  ): Promise<{ success: true; support_case_id: string }> {
    const result = await this.db.query<{ support_case_id: string }>(
      `DELETE FROM support_cases
       WHERE support_case_id = $1
       RETURNING support_case_id`,
      [caseId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Support case not found');
    }
    return {
      success: true,
      support_case_id: row.support_case_id,
    };
  }

  private async getMessages(caseId: string): Promise<SupportCaseMessage[]> {
    const result = await this.db.query<SupportMessageRow>(
      `SELECT ${messageSelectColumns}
       ${messageJoins}
       WHERE m.support_case_id = $1
       ORDER BY m.sent_at ASC NULLS LAST, m.message_id ASC`,
      [caseId],
    );
    return result.rows.map(mapSupportMessage);
  }

  private async isSupportAgent(userId: string): Promise<boolean> {
    const result = await this.db.query(
      `SELECT 1
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.role_id = ur.role_id
       WHERE u.id = $1
         AND u.status = 'active'
         AND u.deleted_at IS NULL
         AND r.permissions->'support' @> '["update"]'::jsonb
       LIMIT 1`,
      [userId],
    );
    return (result.rowCount ?? 0) > 0;
  }
}
