import { Injectable } from '@nestjs/common';
import { RbacRepository } from './rbac.repository.js';

@Injectable()
export class RbacService {

    constructor (private readonly rbacRepository: RbacRepository) {};

    async getUserRoles(userId:string) {
        const roles = await this.rbacRepository.getUserRoles(userId);
        return roles;
    }

   async getUserPermissions(userId:string) {
    return await this.rbacRepository.getUserPermissions(userId);
   }
}
