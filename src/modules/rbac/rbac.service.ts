import { Injectable } from '@nestjs/common';
import { RbacRepository } from './rbac.repository.js';
import { type Roles, EmailSchema } from './types/controller.types.js';

@Injectable()
export class RbacService {
  constructor(private readonly rbacRepository: RbacRepository) {}

  async getUserRoles(email: EmailSchema) {
    const roles = await this.rbacRepository.getUserRoles(email);
    return roles;
  }

  async getUserPermissions(userId: string) {
    return await this.rbacRepository.getUserPermissions(userId);
  }

  async assignRoles(body: Roles) {
    return await this.rbacRepository.assignRoles(body);
  }

  async removeRole(body: Roles) {
    return await this.rbacRepository.removeRole(body);
  }
}
