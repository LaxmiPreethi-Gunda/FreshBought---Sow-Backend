import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';

const csvCell = (value: unknown) => {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

@Injectable()
export class TraceabilityService {
  constructor(private readonly db: DatabaseService) {}

  async recallLookup(lotCode: string) {
    const lotR = await this.db.query(
      `SELECT l.lot_id AS id, l.lot_code AS "lotCode", l.lot_status AS "lotStatus",
              p.product_name AS "productName", s.supplier_name AS "supplierName",
              l.received_at AS "receivedAt", l.expiry_date::text AS "expiryDate"
       FROM lots l
       JOIN products p ON p.product_id = l.product_id
       JOIN suppliers s ON s.supplier_id = l.supplier_id
       WHERE l.lot_code = $1`,
      [lotCode],
    );
    const lot = lotR.rows[0];
    if (!lot) throw new NotFoundException('Lot not found');

    const ordersR = await this.db.query(
      `SELECT o.order_id AS "orderId", o.order_number AS "orderNumber", o.order_status AS status,
              o.placed_at AS "placedAt",
              u.id AS "customerId", u.full_name AS "customerName", u.email AS "customerEmail", u.phone AS "customerPhone",
              oi.product_name_snapshot AS product, oil.packed_weight AS "packedWeightKg",
              oil.packed_at AS "packedAt", o.delivery_address_snapshot AS "deliveryAddress"
       FROM order_item_lots oil
       JOIN order_items oi ON oi.order_item_id = oil.order_item_id
       JOIN orders o ON o.order_id = oi.order_id
       JOIN users u ON u.id = o.user_id
       WHERE oil.lot_id = $1
       ORDER BY o.placed_at`,
      [lot.id],
    );
    return { lot, affectedOrders: ordersR.rows.length, orders: ordersR.rows };
  }

  async recallCsv(lotCode: string): Promise<string> {
    const { lot, orders } = await this.recallLookup(lotCode);
    const header = [
      'Lot',
      'Product',
      'Order number',
      'Order status',
      'Customer',
      'Email',
      'Phone',
      'Packed kg',
      'Packed at',
    ];
    const lines = (orders as any[]).map((o) =>
      [
        lot.lotCode,
        o.product,
        o.orderNumber,
        o.status,
        o.customerName,
        o.customerEmail,
        o.customerPhone,
        o.packedWeightKg,
        o.packedAt,
      ]
        .map(csvCell)
        .join(','),
    );
    return [header.join(','), ...lines].join('\n');
  }

  async lotsForOrder(orderId: string) {
    const r = await this.db.query(
      `SELECT oi.product_name_snapshot AS product, l.lot_code AS "lotCode", l.lot_status AS "lotStatus",
              s.supplier_name AS "supplierName", l.expiry_date::text AS "expiryDate",
              oil.packed_weight AS "packedWeightKg", oil.packed_by AS "packedBy", oil.packed_at AS "packedAt"
       FROM order_item_lots oil
       JOIN order_items oi ON oi.order_item_id = oil.order_item_id
       JOIN lots l ON l.lot_id = oil.lot_id
       JOIN suppliers s ON s.supplier_id = l.supplier_id
       WHERE oi.order_id = $1
       ORDER BY oi.product_name_snapshot`,
      [orderId],
    );
    return r.rows;
  }
}
