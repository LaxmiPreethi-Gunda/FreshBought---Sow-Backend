import { z } from 'zod';

export const addAddressesSchema = z.strictObject({
  address_line: z.string().trim().min(5).max(255),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postal_code: z.string().trim().min(3).max(10),
  address_label: z.string().trim().min(2).max(30).default('Home'),
  recipient_name: z.string().trim().min(2).max(100),
  recipient_phone: z.string().trim().min(10).max(20),
  delivery_instructions: z.string().trim().max(500).optional(),
});

export type AddAddresses = z.infer<typeof addAddressesSchema>;

export const updateAddressesSchema = addAddressesSchema.partial();
export type UpdateAddresses = z.infer<typeof updateAddressesSchema>;

export const addressIdSchema = z.string().uuid();
export type AddressId = z.infer<typeof addressIdSchema>;
