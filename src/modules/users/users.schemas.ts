import { z } from 'zod';

export const userIdSchema = z.string().uuid();

export const createUserSchema = z.strictObject({
  full_name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(12).max(128),
  avatar_url: z.string().optional(),
});

export const updateprofileSchema = z.strictObject({
  full_name: z.string().trim().min(1).max(100).optional(),
  avatar_url: z.string().optional(),
});

export type UpdateProfile = z.infer<typeof updateprofileSchema>;

export type CreateUser = z.infer<typeof createUserSchema>;
