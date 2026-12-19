export const RESOURCES = [
  'profile',
  'users',
  'products',
  'cart',
  'orders',
  'addresses',
  'payments',
  'refunds',
  'inventory',
  'deliveries',
  'support',
  'roles',
  'reports',
  'audits',
] as const;

export type Resource = (typeof RESOURCES)[number];

export type Action =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'cancel'
  | 'assign';

export type Permission = `${Resource}:${Action}`;

export type RolePermissions = Partial<
  Record<Resource, Action[]>
>;