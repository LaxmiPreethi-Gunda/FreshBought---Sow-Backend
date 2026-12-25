import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import type { OrderDetail, OrderListItem } from './orders.dto.js';

@Injectable()
export class OrdersRepository {
  constructor(private readonly db: DatabaseService) {}

  async createOrder(
    userId: string,
    addressId: string,
    slotId: string | null,
    estimatedSubtotal: number,
    deliveryFee: number,
    taxAmount: number,
    totalAmount: number,
    currency: string,
    deliveryInstructions: string | null,
  ) {
    return this.db.query(
      `
      INSERT INTO orders (
        order_number,
        user_id,
        address_id,
        slot_id,
        order_status,
        estimated_subtotal,
        final_subtotal,
        delivery_fee,
        tax_amount,
        total_amount,
        currency,
        delivery_address_snapshot
      )
      VALUES (
        'FB-' || to_char(CURRENT_TIMESTAMP, 'YYYYMMDDHH24MISS') || '_' || substr(gen_random_uuid()::text, 1, 8),
        $1, $2, $3, 'pending_review', $4, NULL, $5, $6, $7, $8, $9
      )
      RETURNING order_id, order_number, order_status, estimated_subtotal,
        final_subtotal, delivery_fee, tax_amount, total_amount, currency,
        placed_at, updated_at
      `,
      [
        userId,
        addressId,
        slotId,
        estimatedSubtotal,
        deliveryFee,
        taxAmount,
        totalAmount,
        currency,
        JSON.stringify({ deliveryInstructions }),
      ],
    );
  }

  async createOrderItems(
    orderId: string,
    items: Array<{
      productId: string;
      prepOptionId: string | null;
      name: string;
      sku: string | null;
      quantity: number;
      unitPrice: number;
      prepFee: number;
      lineEstimate: number;
    }>,
  ) {
    for (const item of items) {
      await this.db.query(
        `INSERT INTO order_items (
          order_id, product_id, prep_option_id, product_name_snapshot,
          sku_snapshot, requested_quantity, estimated_weight,
          estimated_unit_price, preparation_fee, line_total
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [orderId, item.productId, item.prepOptionId, item.name, item.sku,
          item.quantity, item.quantity, item.unitPrice, item.prepFee, item.lineEstimate],
      );
    }
  }

  async getOrderById(orderId: string, userId: string) {
    const result = await this.db.query<OrderDetail>(
      `
      SELECT o.order_id, o.order_number, o.order_status, o.estimated_subtotal,
        o.final_subtotal, o.delivery_fee, o.tax_amount, o.total_amount,
        o.currency, o.customer_consent, o.consent_at, o.placed_at,
        o.updated_at, o.address_id, o.slot_id
      FROM orders o
      WHERE o.order_id = $1 AND o.user_id = $2
      `,
      [orderId, userId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Order not found');
    }

    return result.rows[0];
  }

  async getOrderItems(orderId: string) {
    return this.db.query(
      `
      SELECT oi.order_item_id AS cart_item_id, oi.product_id,
        oi.product_name_snapshot AS product_name, oi.sku_snapshot AS sku,
        img.url AS image_url, v.variant_name, po.option_name AS prep_name,
        COALESCE(oi.final_weight, oi.estimated_weight, oi.requested_quantity) AS quantity,
        p.unit,
        COALESCE(oi.final_unit_price, oi.estimated_unit_price) AS unit_price,
        oi.line_total AS line_estimate, COALESCE(ps.stock_kg, 0) AS stock_kg,
        NULL::text AS substitution_preference
      FROM order_items oi
      JOIN products p ON p.product_id = oi.product_id
      LEFT JOIN variants v ON v.variant_id = oi.variant_id
      LEFT JOIN prep_options po ON po.prep_option_id = oi.prep_option_id
      LEFT JOIN product_stock ps ON ps.product_id = oi.product_id
      LEFT JOIN LATERAL (
        SELECT url FROM product_images WHERE product_id = oi.product_id
        ORDER BY is_primary DESC, sort_order, created_at LIMIT 1
      ) img ON TRUE
      WHERE oi.order_id = $1
      ORDER BY oi.created_at, oi.order_item_id
      `,
      [orderId],
    );
  }

  async listOrders(limit: number = 50, offset: number = 0) {
    return this.db.query<OrderListItem>(
      `
      SELECT o.order_id, o.order_number, o.order_status, o.total_amount,
        o.currency, o.placed_at, o.updated_at, u.email as customer_email
      FROM orders o
      JOIN users u ON u.id = o.user_id
      ORDER BY o.placed_at DESC
      LIMIT $1 OFFSET $2
      `,
      [limit, offset],
    );
  }

  async listCustomerOrders(
    userId: string,
    limit: number = 50,
    offset: number = 0,
  ) {
    return this.db.query(
      `
      SELECT o.order_id, o.order_number, o.order_status, o.estimated_subtotal,
        o.final_subtotal, o.total_amount, o.currency, o.placed_at, o.updated_at
      FROM orders o
      WHERE o.user_id = $1
      ORDER BY o.placed_at DESC
      LIMIT $2 OFFSET $3
      `,
      [userId, limit, offset],
    );
  }

  async adjustOrderItems(
    orderId: string,
    adjustments: Array<{
      itemId: string;
      newWeightKg: number;
      newAmount: number;
    }>,
  ) {
    const results = [];
    for (const adj of adjustments) {
      const result = await this.db.query(
        `
        UPDATE order_items
        SET final_weight = $1,
            line_total = $2
        WHERE order_item_id = $3 AND order_id = $4
        RETURNING order_item_id, final_weight, line_total
        `,
        [adj.newWeightKg, adj.newAmount, adj.itemId, orderId],
      );
      if (result.rowCount === 0) {
        throw new NotFoundException(`Cart item ${adj.itemId} not found`);
      }
      results.push(result.rows[0]);
    }
    return results;
  }

  async updateOrderTotals(
    orderId: string,
    estimatedSubtotal: number,
    finalSubtotal: number | null,
    deliveryFee: number,
    taxAmount: number,
    totalAmount: number,
  ) {
    return this.db.query(
      `
      UPDATE orders
      SET estimated_subtotal = $1,
          final_subtotal = $2,
          delivery_fee = $3,
          tax_amount = $4,
          total_amount = $5,
          order_status = 'price_adjusted',
          updated_at = CURRENT_TIMESTAMP
      WHERE order_id = $6
      RETURNING order_id, order_status, estimated_subtotal, final_subtotal,
        delivery_fee, tax_amount, total_amount, updated_at
      `,
      [
        estimatedSubtotal,
        finalSubtotal,
        deliveryFee,
        taxAmount,
        totalAmount,
        orderId,
      ],
    );
  }

  async finalizeOrder(
    orderId: string,
    finalTotal: number,
    notes: string | null,
  ) {
    return this.db.query(
      `
      UPDATE orders
      SET final_subtotal = $1,
          total_amount = $1,
          order_status = 'ready_for_payment',
          updated_at = CURRENT_TIMESTAMP
      WHERE order_id = $2
      RETURNING order_id, order_number, order_status, final_subtotal,
        total_amount, updated_at
      `,
      [finalTotal, orderId],
    );
  }

  async cancelOrder(orderId: string, userId: string) {
    const result = await this.db.query(
      `
      UPDATE orders
      SET order_status = 'cancelled',
          updated_at = CURRENT_TIMESTAMP
      WHERE order_id = $1 AND user_id = $2
        AND order_status IN ('pending_review', 'price_adjusted')
      RETURNING order_id, order_status, updated_at
      `,
      [orderId, userId],
    );

    if (result.rowCount === 0) {
      throw new BadRequestException('Order cannot be cancelled');
    }

    return result.rows[0];
  }

  async getOrderForReview(orderId: string) {
    const result = await this.db.query(
      `
      SELECT o.order_id, o.order_number, o.order_status, o.estimated_subtotal,
        o.final_subtotal, o.delivery_fee, o.tax_amount, o.total_amount,
        o.currency, o.customer_consent, o.consent_at, o.address_id, o.slot_id,
        o.placed_at, o.updated_at, u.email as customer_email,
        u.full_name as customer_name
      FROM orders o
      JOIN users u ON u.id = o.user_id
      WHERE o.order_id = $1
      `,
      [orderId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Order not found');
    }

    return result.rows[0];
  }

  async markOrderPaymentPending(orderId: string) {
    return this.db.query(
      `
      UPDATE orders
      SET order_status = 'payment_pending',
          updated_at = CURRENT_TIMESTAMP
      WHERE order_id = $1 AND order_status = 'ready_for_payment'
      RETURNING order_id, order_status, updated_at
      `,
      [orderId],
    );
  }

  async markOrderReadyForPayment(orderId: string) {
    return this.db.query(
      `
      UPDATE orders
      SET order_status = 'ready_for_payment',
          updated_at = CURRENT_TIMESTAMP
      WHERE order_id = $1 AND order_status = 'payment_pending'
      RETURNING order_id, order_status, updated_at
      `,
      [orderId],
    );
  }

  async confirmOrder(orderId: string) {
    return this.db.query(
      `
      UPDATE orders
      SET order_status = 'confirmed',
          updated_at = CURRENT_TIMESTAMP
      WHERE order_id = $1
      RETURNING order_id, order_status, updated_at
      `,
      [orderId],
    );
  }
}
