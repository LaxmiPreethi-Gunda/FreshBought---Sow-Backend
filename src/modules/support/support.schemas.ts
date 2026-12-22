import { z } from 'zod';

export const SUPPORT_CASE_TYPES = [
  'order_issue',
  'delivery_issue',
  'payment_issue',
  'refund_request',
  'product_issue',
  'general_question',
] as const;

export const SUPPORT_CASE_PRIORITIES = [
  'low',
  'normal',
  'high',
  'urgent',
] as const;

export const SUPPORT_CASE_STATUSES = [
  'open',
  'in_progress',
  'waiting_for_customer',
  'resolved',
  'closed',
] as const;

export const supportCaseTypeSchema = z.enum(SUPPORT_CASE_TYPES);
export const supportCasePrioritySchema = z.enum(SUPPORT_CASE_PRIORITIES);
export const supportCaseStatusSchema = z.enum(SUPPORT_CASE_STATUSES);

export type SupportCaseType = z.infer<typeof supportCaseTypeSchema>;
export type SupportCasePriority = z.infer<typeof supportCasePrioritySchema>;
export type SupportCaseStatus = z.infer<typeof supportCaseStatusSchema>;

export const supportCaseIdSchema = z.string().uuid();
export type SupportCaseId = z.infer<typeof supportCaseIdSchema>;

export const createSupportCaseSchema = z.strictObject({
  order_id: z.string().uuid().optional(),
  case_type: supportCaseTypeSchema,
  subject: z.string().trim().min(3).max(255),
  description: z.string().trim().min(10).max(5000),
});

export type CreateSupportCase = z.infer<typeof createSupportCaseSchema>;

export const createSupportMessageSchema = z.strictObject({
  message: z.string().trim().min(1).max(5000),
  attachment_url: z.string().trim().url().max(2048).optional(),
});

export type CreateSupportMessage = z.infer<typeof createSupportMessageSchema>;

export const updateSupportCaseSchema = z.strictObject({
  case_status: supportCaseStatusSchema.optional(),
  priority: supportCasePrioritySchema.optional(),
  assigned_staff_id: z.string().uuid().nullable().optional(),
  resolution: z.string().trim().min(1).max(5000).nullable().optional(),
});

export type UpdateSupportCase = z.infer<typeof updateSupportCaseSchema>;

export const listSupportCasesQuerySchema = z.strictObject({
  status: supportCaseStatusSchema.optional(),
  case_type: supportCaseTypeSchema.optional(),
  priority: supportCasePrioritySchema.optional(),
  assigned_staff_id: z.string().uuid().optional(),
  order_id: z.string().uuid().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ListSupportCasesQuery = z.infer<typeof listSupportCasesQuerySchema>;
