import { Injectable } from '@nestjs/common';
import { RbacService } from '../rbac/rbac.service.js';
import { SupportRepository } from './support.repository.js';
import type {
  CreateSupportCase,
  CreateSupportMessage,
  ListSupportCasesQuery,
  UpdateSupportCase,
} from './support.schemas.js';

interface RolePermissionRow {
  permissions?: unknown;
}

@Injectable()
export class SupportService {
  constructor(
    private readonly supportRepository: SupportRepository,
    private readonly rbacService: RbacService,
  ) {}

  createCase(userId: string, body: CreateSupportCase) {
    return this.supportRepository.createCase(userId, body);
  }

  async listCases(userId: string, query: ListSupportCasesQuery) {
    const canManage = await this.canManageCases(userId);
    const result = await this.supportRepository.listCases(
      userId,
      canManage,
      query,
    );
    return {
      items: result.items,
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async getCaseById(userId: string, caseId: string) {
    const canManage = await this.canManageCases(userId);
    return this.supportRepository.getCaseById(userId, caseId, canManage);
  }

  addCustomerMessage(
    userId: string,
    caseId: string,
    body: CreateSupportMessage,
  ) {
    return this.supportRepository.addMessage(userId, caseId, body, false);
  }

  addStaffMessage(userId: string, caseId: string, body: CreateSupportMessage) {
    return this.supportRepository.addMessage(userId, caseId, body, true);
  }

  updateCase(caseId: string, body: UpdateSupportCase) {
    return this.supportRepository.updateCase(caseId, body);
  }

  deleteCase(caseId: string) {
    return this.supportRepository.deleteCase(caseId);
  }

  private async canManageCases(userId: string): Promise<boolean> {
    const roles = (await this.rbacService.getUserPermissions(
      userId,
    )) as RolePermissionRow[];

    return roles.some((role) => {
      if (
        typeof role.permissions !== 'object' ||
        role.permissions === null ||
        !('support' in role.permissions)
      ) {
        return false;
      }
      const supportPermissions = (role.permissions as Record<string, unknown>)
        .support;
      return (
        Array.isArray(supportPermissions) &&
        supportPermissions.includes('update')
      );
    });
  }
}
