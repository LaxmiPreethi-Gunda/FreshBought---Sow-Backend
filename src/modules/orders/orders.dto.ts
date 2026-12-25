import { z } from 'zod';

export const ReserveOrderSchema = z.object({
  addressId: z.string().uuid(),
  slotId: z.string().uuid().optional(),
  deliveryInstructions: z.string().optional(),
});

export const AdjustOrderItemSchema = z.object({
  itemId: z.string().uuid(),
  newWeightKg: z.number().positive(),
  newAmount: z.number().positive(),
});

export const AdjustOrderSchema = z.object({
  adjustments: z.array(AdjustOrderItemSchema),
  notes: z.string().optional(),
});

export const FinalizeOrderSchema = z.object({
  finalTotal: z.number().positive(),
  notes: z.string().optional(),
});

export type ReserveOrderDto = z.infer<typeof ReserveOrderSchema>;
export type AdjustOrderDto = z.infer<typeof AdjustOrderSchema>;
export type FinalizeOrderDto = z.infer<typeof FinalizeOrderSchema>;

export interface OrderItem {
  cart_item_id: string;
  product_id: string;
  product_name: string;
  sku: string | null;
  image_url: string | null;
  variant_name: string | null;
  prep_name: string | null;
  quantity: number;
  unit: string;
  unit_price: number;
  stored_unit_price: number;
  line_estimate: number;
  stock_kg: number;
  issues: string[];
}

export interface OrderDetail {
  order_id: string;
  order_number: string;
  order_status: string;
  estimated_subtotal: number;
  final_subtotal: number | null;
  delivery_fee: number;
  tax_amount: number;
  total_amount: number;
  currency: string;
  customer_consent: boolean;
  consent_at: string | null;
  placed_at: string;
  updated_at: string;
  address_id: string | null;
  slot_id: string | null;
  items: OrderItem[];
}

export interface OrderListItem {
  order_id: string;
  order_number: string;
  order_status: string;
  total_amount: number;
  currency: string;
  placed_at: string;
  updated_at: string;
  customer_email: string;
}
