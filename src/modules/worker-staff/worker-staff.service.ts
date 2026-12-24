import { Injectable } from '@nestjs/common';
import { WorkerStaffRepository } from './worker-staff.repository.js';
import type { WorkerStaffRole } from './worker-staff.schemas.js';

@Injectable()
export class WorkerStaffService {
  constructor(private readonly repository: WorkerStaffRepository) {}

  list() {
    return this.repository.list();
  }

  setRole(userId: string, role: WorkerStaffRole) {
    return this.repository.setRole(userId, role);
  }

  removeWorkerAccess(userId: string) {
    return this.repository.removeWorkerAccess(userId);
  }
}
