import { z } from 'zod';

export const createWorkerInvitationSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(255),
  role: z.enum(['staff', 'driver']),
});

export type CreateWorkerInvitation = z.infer<
  typeof createWorkerInvitationSchema
>;

export const inviteTokenSchema = z
  .string()
  .min(40)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

export const acceptWorkerInvitationSchema = z.strictObject({
  token: inviteTokenSchema,
});

export type WorkerInvitationRole = CreateWorkerInvitation['role'];
