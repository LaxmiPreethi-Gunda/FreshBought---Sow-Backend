import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { RbacService } from '../../rbac/rbac.service.js';
import { SupportRepository } from '../support.repository.js';
import { SupportService } from '../support.service.js';

describe('SupportService', () => {
  let service: SupportService;

  const supportRepository = {
    createCase: vi.fn(),
    listCases: vi.fn(),
    getCaseById: vi.fn(),
    addMessage: vi.fn(),
    updateCase: vi.fn(),
    deleteCase: vi.fn(),
  };
  const rbacService = {
    getUserPermissions: vi.fn(),
  };

  const userId = 'c0a80123-4567-4890-abcd-ef0123456789';
  const caseId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupportService,
        { provide: SupportRepository, useValue: supportRepository },
        { provide: RbacService, useValue: rbacService },
      ],
    }).compile();

    service = module.get<SupportService>(SupportService);
  });

  it('scopes case lists to the customer when they cannot manage support', async () => {
    rbacService.getUserPermissions.mockResolvedValue([
      { permissions: { support: ['read', 'create'] } },
    ]);
    supportRepository.listCases.mockResolvedValue({
      items: [{ support_case_id: caseId }],
      total: 1,
    });

    const query = { limit: 20, offset: 0 };
    await expect(service.listCases(userId, query)).resolves.toEqual({
      items: [{ support_case_id: caseId }],
      total: 1,
      limit: 20,
      offset: 0,
    });

    expect(supportRepository.listCases).toHaveBeenCalledWith(
      userId,
      false,
      query,
    );
  });

  it('allows staff and admins to list and read all cases', async () => {
    rbacService.getUserPermissions.mockResolvedValue([
      { permissions: { support: ['read', 'update'] } },
    ]);
    supportRepository.listCases.mockResolvedValue({ items: [], total: 0 });
    supportRepository.getCaseById.mockResolvedValue({
      support_case_id: caseId,
    });

    await service.listCases(userId, { limit: 20, offset: 0 });
    await service.getCaseById(userId, caseId);

    expect(supportRepository.listCases).toHaveBeenCalledWith(userId, true, {
      limit: 20,
      offset: 0,
    });
    expect(supportRepository.getCaseById).toHaveBeenCalledWith(
      userId,
      caseId,
      true,
    );
  });

  it('treats malformed or missing permissions as customer access', async () => {
    rbacService.getUserPermissions.mockResolvedValue([
      { permissions: null },
      { permissions: { support: 'update' } },
    ]);
    supportRepository.listCases.mockResolvedValue({ items: [], total: 0 });

    await service.listCases(userId, { limit: 20, offset: 0 });

    expect(supportRepository.listCases).toHaveBeenCalledWith(userId, false, {
      limit: 20,
      offset: 0,
    });
  });

  it('delegates customer and staff message creation with the right scope', async () => {
    supportRepository.addMessage.mockResolvedValue({
      message: { message_id: 'message-1' },
      case_status: 'open',
    });
    const body = { message: 'Hello' };

    await service.addCustomerMessage(userId, caseId, body);
    await service.addStaffMessage(userId, caseId, body);

    expect(supportRepository.addMessage).toHaveBeenNthCalledWith(
      1,
      userId,
      caseId,
      body,
      false,
    );
    expect(supportRepository.addMessage).toHaveBeenNthCalledWith(
      2,
      userId,
      caseId,
      body,
      true,
    );
  });

  it('delegates case creation, updates, and deletion', async () => {
    supportRepository.createCase.mockResolvedValue({ support_case_id: caseId });
    supportRepository.updateCase.mockResolvedValue({ support_case_id: caseId });
    supportRepository.deleteCase.mockResolvedValue({
      success: true,
      support_case_id: caseId,
    });

    const createBody = {
      case_type: 'order_issue' as const,
      subject: 'Missing item',
      description: 'The order arrived without the salmon fillets.',
    };
    await service.createCase(userId, createBody);
    await service.updateCase(caseId, { case_status: 'resolved' });
    await service.deleteCase(caseId);

    expect(supportRepository.createCase).toHaveBeenCalledWith(
      userId,
      createBody,
    );
    expect(supportRepository.updateCase).toHaveBeenCalledWith(caseId, {
      case_status: 'resolved',
    });
    expect(supportRepository.deleteCase).toHaveBeenCalledWith(caseId);
  });
});
