import { Test, TestingModule } from '@nestjs/testing';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { vi } from 'vitest';
import { RbacService } from '../../rbac/rbac.service.js';
import { SupportManagementController } from '../support-management.controller.js';
import { SupportService } from '../support.service.js';

describe('SupportManagementController', () => {
  let controller: SupportManagementController;
  const supportService = {
    updateCase: vi.fn(),
    addStaffMessage: vi.fn(),
    deleteCase: vi.fn(),
  };
  const session = {
    user: { id: 'c0a80123-4567-4890-abcd-ef0123456789' },
  } as UserSession;
  const caseId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SupportManagementController],
      providers: [
        { provide: SupportService, useValue: supportService },
        { provide: RbacService, useValue: {} },
      ],
    }).compile();

    controller = module.get<SupportManagementController>(
      SupportManagementController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates staff updates, replies, and deletions', async () => {
    const updateBody = { case_status: 'resolved' as const };
    const messageBody = { message: 'We are on it.' };

    await controller.updateCase(caseId, updateBody);
    await controller.addMessage(caseId, session, messageBody);
    await controller.deleteCase(caseId);

    expect(supportService.updateCase).toHaveBeenCalledWith(caseId, updateBody);
    expect(supportService.addStaffMessage).toHaveBeenCalledWith(
      session.user.id,
      caseId,
      messageBody,
    );
    expect(supportService.deleteCase).toHaveBeenCalledWith(caseId);
  });
});
