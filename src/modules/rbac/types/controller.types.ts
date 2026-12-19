import { z } from 'zod';

export const emailSchema = z.strictObject({
  email: z.email(),
});
export type EmailSchema = z.infer<typeof emailSchema>;

export const RolesSchema = z.strictObject({
  role: z.enum(['admin', 'staff', 'customer', 'driver']),
  id: z.string().trim(),
});
export type Roles = z.infer<typeof RolesSchema>;
