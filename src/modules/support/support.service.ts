import { Injectable } from '@nestjs/common';
import { SupportRepository } from './support.repository.js';
import type {
  CreateSupportCase,
  CreateSupportMessage,
  ListSupportCasesQuery,
  UpdateSupportCase,
} from './support.schemas.js';

@Injectable()
export class SupportService {
  constructor(private readonly supportRepository: SupportRepository) {}

  createCase(userId: string, body: CreateSupportCase) {
    return this.supportRepository.createCase(userId, body);
  }

  async listCases(userId: string, query: ListSupportCasesQuery) {
    const result = await this.supportRepository.listCases(userId, false, query);
    return {
      items: result.items,
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async getCaseById(userId: string, caseId: string) {
    return this.supportRepository.getCaseById(userId, caseId, false);
  }

  async listManagedCases(query: ListSupportCasesQuery) {
    const result = await this.supportRepository.listCases('', true, query);
    return {
      items: result.items,
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  getManagedCaseById(caseId: string) {
    return this.supportRepository.getCaseById('', caseId, true);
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
}
