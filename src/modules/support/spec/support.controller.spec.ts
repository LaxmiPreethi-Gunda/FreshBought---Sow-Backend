import { Test, TestingModule } from '@nestjs/testing';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { vi } from 'vitest';
import { RbacService } from '../../rbac/rbac.service.js';
import { SupportController } from '../support.controller.js';
import { SupportService } from '../support.service.js';

describe('SupportController', () => {
  let controller: SupportController;
  const supportService = {
    createCase: vi.fn(),
    listCases: vi.fn(),
    getCaseById: vi.fn(),
    addCustomerMessage: vi.fn(),
  };
  const session = {
    user: { id: 'c0a80123-4567-4890-abcd-ef0123456789' },
  } as UserSession;
  const caseId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SupportController],
      providers: [
        { provide: SupportService, useValue: supportService },
        { provide: RbacService, useValue: {} },
      ],
    }).compile();

    controller = module.get<SupportController>(SupportController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('passes the authenticated user to case and message operations', async () => {
    const createBody = {
      case_type: 'order_issue' as const,
      subject: 'Missing item',
      description: 'The order arrived without the salmon fillets.',
    };
    const messageBody = { message: 'Any update?' };
    const query = { limit: 20, offset: 0 };

    await controller.createCase(session, createBody);
    await controller.listCases(session, query);
    await controller.getCaseById(caseId, session);
    await controller.addMessage(caseId, session, messageBody);

    expect(supportService.createCase).toHaveBeenCalledWith(
      session.user.id,
      createBody,
    );
    expect(supportService.listCases).toHaveBeenCalledWith(
      session.user.id,
      query,
    );
    expect(supportService.getCaseById).toHaveBeenCalledWith(
      session.user.id,
      caseId,
    );
    expect(supportService.addCustomerMessage).toHaveBeenCalledWith(
      session.user.id,
      caseId,
      messageBody,
    );
  });
});
