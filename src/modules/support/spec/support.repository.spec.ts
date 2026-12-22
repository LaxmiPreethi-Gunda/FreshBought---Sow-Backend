import { BadRequestException, NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import { DatabaseService } from '../../../database/database.service.js';
import {
  generateCaseNumber,
  SupportRepository,
} from '../support.repository.js';

describe('SupportRepository', () => {
  const query = vi.fn();
  const clientQuery = vi.fn();
  const client = { query: clientQuery };
  const withTransaction = vi.fn(
    async <T>(callback: (client: typeof client) => Promise<T>) =>
      callback(client),
  );
  const repository = new SupportRepository({
    query,
    withTransaction,
  } as unknown as DatabaseService);

  const userId = 'c0a80123-4567-4890-abcd-ef0123456789';
  const caseId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';
  const orderId = '5a0ef8d8-9946-4f82-a89d-d40d19c3a232';
  const staffId = '7b0ef8d8-9946-4f82-a89d-d40d19c3a233';
  const now = new Date('2026-01-01T00:00:00.000Z');

  const caseRow = {
    support_case_id: caseId,
    case_number: 'SC-20260101-ABCDEF1234',
    user_id: userId,
    user_email: 'customer@example.com',
    user_name: 'Sample Customer',
    order_id: orderId,
    order_number: 'FB-1001',
    assigned_staff_id: null,
    assigned_staff_name: null,
    case_type: 'order_issue',
    priority: 'normal',
    subject: 'Missing item',
    description: 'The order arrived without the salmon fillets.',
    case_status: 'open',
    resolution: null,
    opened_at: now,
    resolved_at: null,
    updated_at: now,
    message_count: 0,
  };

  const messageRow = {
    message_id: '8c0ef8d8-9946-4f82-a89d-d40d19c3a234',
    support_case_id: caseId,
    sender_user_id: userId,
    sender_name: 'Sample Customer',
    sender_email: 'customer@example.com',
    message: 'Any update?',
    attachment_url: null,
    sent_at: now,
  };

  beforeEach(() => {
    query.mockReset();
    clientQuery.mockReset();
    withTransaction.mockClear();
  });

  it('generates readable, unique support case numbers', () => {
    const first = generateCaseNumber(now);
    const second = generateCaseNumber(now);

    expect(first).toMatch(/^SC-20260101-[0-9A-F]{10}$/);
    expect(second).toMatch(/^SC-20260101-[0-9A-F]{10}$/);
    expect(first).not.toBe(second);
  });

  it('creates a case for an order owned by the user', async () => {
    query
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ order_id: orderId }] })
      .mockResolvedValueOnce({ rows: [caseRow] });

    await expect(
      repository.createCase(userId, {
        order_id: orderId,
        case_type: 'order_issue',
        subject: 'Missing item',
        description: 'The order arrived without the salmon fillets.',
      }),
    ).resolves.toMatchObject({ support_case_id: caseId });

    expect(query).toHaveBeenNthCalledWith(
      1,
      'SELECT order_id FROM orders WHERE order_id = $1 AND user_id = $2',
      [orderId, userId],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO support_cases'),
      [
        expect.stringMatching(/^SC-\d{8}-[0-9A-F]{10}$/),
        userId,
        orderId,
        'order_issue',
        'Missing item',
        'The order arrived without the salmon fillets.',
      ],
    );
  });

  it('rejects a case linked to an order the user does not own', async () => {
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

    await expect(
      repository.createCase(userId, {
        order_id: orderId,
        case_type: 'order_issue',
        subject: 'Missing item',
        description: 'The order arrived without the salmon fillets.',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(query).toHaveBeenCalledTimes(1);
  });

  it('retries case creation when a generated case number collides', async () => {
    query
      .mockRejectedValueOnce({ code: '23505' })
      .mockResolvedValueOnce({ rows: [caseRow] });

    await expect(
      repository.createCase(userId, {
        case_type: 'general_question',
        subject: 'Question',
        description: 'I have a question about my delivery window.',
      }),
    ).resolves.toMatchObject({ support_case_id: caseId });

    expect(query).toHaveBeenCalledTimes(2);
  });

  it('scopes customer case lists and applies filters and pagination', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 2 }] })
      .mockResolvedValueOnce({ rows: [caseRow] });

    await expect(
      repository.listCases(userId, false, {
        status: 'open',
        case_type: 'order_issue',
        priority: 'normal',
        q: '100%_off',
        limit: 10,
        offset: 5,
      }),
    ).resolves.toEqual({
      items: [expect.objectContaining({ support_case_id: caseId })],
      total: 2,
    });

    const countCall = query.mock.calls[0]!;
    expect(countCall[0]).toContain('sc.user_id = $1');
    expect(countCall[0]).toContain('sc.case_status = $2');
    expect(countCall[0]).toContain('sc.case_type = $3');
    expect(countCall[0]).toContain('sc.priority = $4');
    expect(countCall[0]).toContain("ILIKE $5 ESCAPE '!'");
    expect(countCall[1]).toEqual([
      userId,
      'open',
      'order_issue',
      'normal',
      '%100!%!_off%',
    ]);

    const listCall = query.mock.calls[1]!;
    expect(listCall[0]).toContain('LIMIT $6 OFFSET $7');
    expect(listCall[1]).toEqual([
      userId,
      'open',
      'order_issue',
      'normal',
      '%100!%!_off%',
      10,
      5,
    ]);
  });

  it('does not restrict staff case lists to the staff user id', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });

    await repository.listCases(staffId, true, { limit: 20, offset: 0 });

    const countCall = query.mock.calls[0]!;
    expect(countCall[0]).not.toContain('sc.user_id =');
    expect(countCall[1]).toEqual([]);
    expect(query.mock.calls[1]![1]).toEqual([20, 0]);
  });

  it('scopes case details to the owner and includes messages', async () => {
    query
      .mockResolvedValueOnce({ rows: [caseRow] })
      .mockResolvedValueOnce({ rows: [messageRow] });

    await expect(
      repository.getCaseById(userId, caseId, false),
    ).resolves.toMatchObject({
      support_case_id: caseId,
      messages: [expect.objectContaining({ message: 'Any update?' })],
    });

    const caseCall = query.mock.calls[0]!;
    expect(caseCall[0]).toContain('WHERE sc.support_case_id = $1');
    expect(caseCall[0]).toContain('AND sc.user_id = $2');
    expect(caseCall[1]).toEqual([caseId, userId]);
    expect(query.mock.calls[1]![1]).toEqual([caseId]);
  });

  it('lets staff read any case and hides missing cases', async () => {
    query
      .mockResolvedValueOnce({ rows: [caseRow] })
      .mockResolvedValueOnce({ rows: [] });
    await repository.getCaseById(staffId, caseId, true);
    expect(query.mock.calls[0]![0]).not.toContain('AND sc.user_id =');
    expect(query.mock.calls[0]![1]).toEqual([caseId]);

    query.mockReset();
    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.getCaseById(userId, caseId, false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('adds a customer reply and moves waiting or resolved cases forward', async () => {
    clientQuery
      .mockResolvedValueOnce({
        rows: [
          { support_case_id: caseId, user_id: userId, case_status: 'resolved' },
        ],
      })
      .mockResolvedValueOnce({ rows: [messageRow] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] });

    await expect(
      repository.addMessage(userId, caseId, { message: 'Any update?' }, false),
    ).resolves.toMatchObject({ case_status: 'open' });

    const lockCall = clientQuery.mock.calls[0]!;
    expect(lockCall[0]).toContain('AND user_id = $2');
    expect(lockCall[0]).toContain('FOR UPDATE');
    expect(lockCall[1]).toEqual([caseId, userId]);

    const insertCall = clientQuery.mock.calls[1]!;
    expect(insertCall[0]).toContain('INSERT INTO support_case_messages');
    expect(insertCall[1]).toEqual([caseId, userId, 'Any update?', null]);

    const updateCall = clientQuery.mock.calls[2]!;
    expect(updateCall[0]).toContain('resolved_at = CASE');
    expect(updateCall[1]).toEqual(['open', caseId]);
  });

  it('moves cases to in_progress when staff reply', async () => {
    clientQuery
      .mockResolvedValueOnce({
        rows: [
          { support_case_id: caseId, user_id: userId, case_status: 'open' },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ ...messageRow, sender_user_id: staffId }],
      })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] });

    await expect(
      repository.addMessage(
        staffId,
        caseId,
        { message: 'We are on it.' },
        true,
      ),
    ).resolves.toMatchObject({ case_status: 'in_progress' });

    expect(clientQuery.mock.calls[0]![0]).not.toContain('AND user_id =');
    expect(clientQuery.mock.calls[0]![1]).toEqual([caseId]);
    expect(clientQuery.mock.calls[2]![1]).toEqual(['in_progress', caseId]);
  });

  it('rejects replies to closed cases and cases owned by another user', async () => {
    clientQuery.mockResolvedValueOnce({
      rows: [
        { support_case_id: caseId, user_id: userId, case_status: 'closed' },
      ],
    });
    await expect(
      repository.addMessage(userId, caseId, { message: 'Hello' }, false),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(clientQuery).toHaveBeenCalledTimes(1);

    clientQuery.mockReset();
    clientQuery.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.addMessage(userId, caseId, { message: 'Hello' }, false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires at least one field when updating a case', async () => {
    await expect(repository.updateCase(caseId, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('validates assigned staff and updates status, priority, and resolution', async () => {
    query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    await expect(
      repository.updateCase(caseId, { assigned_staff_id: staffId }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]![0]).toContain(
      "r.permissions->'support' @> '[\"update\"]'::jsonb",
    );

    query.mockReset();
    query
      .mockResolvedValueOnce({ rowCount: 1, rows: [{}] })
      .mockResolvedValueOnce({
        rows: [
          {
            ...caseRow,
            assigned_staff_id: staffId,
            assigned_staff_name: 'Support Agent',
            priority: 'high',
            case_status: 'resolved',
            resolution: 'Refund issued.',
            resolved_at: now,
          },
        ],
      });

    await expect(
      repository.updateCase(caseId, {
        case_status: 'resolved',
        priority: 'high',
        assigned_staff_id: staffId,
        resolution: 'Refund issued.',
      }),
    ).resolves.toMatchObject({
      assigned_staff_id: staffId,
      case_status: 'resolved',
      priority: 'high',
    });

    const updateCall = query.mock.calls[1]!;
    expect(updateCall[0]).toContain('case_status = $1');
    expect(updateCall[0]).toContain('priority = $2');
    expect(updateCall[0]).toContain('assigned_staff_id = $3');
    expect(updateCall[0]).toContain('resolution = $4');
    expect(updateCall[0]).toContain(
      'resolved_at = COALESCE(resolved_at, CURRENT_TIMESTAMP)',
    );
    expect(updateCall[0]).toContain('updated_at = CURRENT_TIMESTAMP');
    expect(updateCall[0]).toContain('WHERE support_case_id = $5');
    expect(updateCall[1]).toEqual([
      'resolved',
      'high',
      staffId,
      'Refund issued.',
      caseId,
    ]);
  });

  it('clears resolved_at when a case is reopened', async () => {
    query.mockResolvedValueOnce({
      rows: [{ ...caseRow, case_status: 'open', resolved_at: null }],
    });

    await repository.updateCase(caseId, { case_status: 'open' });

    expect(query.mock.calls[0]![0]).toContain('resolved_at = NULL');
    expect(query.mock.calls[0]![1]).toEqual(['open', caseId]);
  });

  it('deletes a case or reports it as missing', async () => {
    query.mockResolvedValueOnce({
      rows: [{ support_case_id: caseId }],
    });
    await expect(repository.deleteCase(caseId)).resolves.toEqual({
      success: true,
      support_case_id: caseId,
    });

    query.mockResolvedValueOnce({ rows: [] });
    await expect(repository.deleteCase(caseId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
