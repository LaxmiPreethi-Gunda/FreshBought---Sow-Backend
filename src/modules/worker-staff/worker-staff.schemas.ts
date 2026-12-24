import { z } from 'zod';

export const workerStaffIdSchema = z.string().uuid();

export const setWorkerStaffRoleSchema = z.strictObject({
  role: z.enum(['staff', 'driver']),
});

export type WorkerStaffId = z.infer<typeof workerStaffIdSchema>;
export type WorkerStaffRole = z.infer<typeof setWorkerStaffRoleSchema>['role'];
