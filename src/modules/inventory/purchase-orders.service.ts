import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AuditService } from '../../lib/audit.service.js';
import { mapDbError } from '../../lib/pg-errors.js';
import { round2 } from '../../lib/money.js';
import { DatabaseService } from '../../database/database.service.js';
import { CreatePurchaseOrderDto } from './dto/inventory.dto.js';

const NEXT_STATUS: Record<string, string[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['confirmed', 'cancelled'],
  confirmed: ['cancelled'],
  partially_received: [],
  received: [],
  cancelled: [],
};

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const r = await this.db.query(
      `SELECT po.purchase_order_id AS id, po.purchase_order_number AS "number", s.supplier_name AS "supplierName",
              po.status, po.total_amount AS "totalAmount", po.expected_delivery_date::text AS "expectedDeliveryDate",
              po.order_date AS "orderDate"
       FROM purchase_orders po JOIN suppliers s ON s.supplier_id = po.supplier_id
       ORDER BY po.order_date DESC LIMIT 200`,
    );
    return r.rows;
  }

  async get(id: string) {
    const r = await this.db.query(
      `SELECT po.purchase_order_id AS id, po.purchase_order_number AS "number", po.supplier_id AS "supplierId",
              s.supplier_name AS "supplierName", po.status, po.total_amount AS "totalAmount", po.notes,
              po.expected_delivery_date::text AS "expectedDeliveryDate", po.received_date AS "receivedDate"
       FROM purchase_orders po JOIN suppliers s ON s.supplier_id = po.supplier_id
       WHERE po.purchase_order_id = $1`,
      [id],
    );
    const order = r.rows[0];
    if (!order) throw new NotFoundException('Purchase order not found');
    const items = await this.db.query(
      `SELECT poi.purchase_order_item_id AS id, poi.product_id AS "productId", p.product_name AS "productName",
              poi.ordered_quantity AS "orderedQuantity", poi.received_quantity AS "receivedQuantity", poi.unit_cost AS "unitCost"
       FROM purchase_order_items poi JOIN products p ON p.product_id = poi.product_id
       WHERE poi.purchase_order_id = $1 ORDER BY p.product_name`,
      [id],
    );
    return { ...order, items: items.rows };
  }

  async create(dto: CreatePurchaseOrderDto, actorId: string) {
    const id = await this.db.withTransaction(async (client) => {
      try {
        const number = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomBytes(2).toString('hex').toUpperCase()}`;
        const total = round2(
          dto.items.reduce(
            (sum, item) => sum + item.orderedQuantity * item.unitCost,
            0,
          ),
        );
        const r = await client.query(
          `INSERT INTO purchase_orders (supplier_id, purchase_order_number, expected_delivery_date, total_amount, notes)
           VALUES ($1,$2,$3,$4,$5) RETURNING purchase_order_id`,
          [
            dto.supplierId,
            number,
            dto.expectedDeliveryDate ?? null,
            total,
            dto.notes ?? null,
          ],
        );
        const orderId = r.rows[0].purchase_order_id as string;
        for (const item of dto.items) {
          await client.query(
            `INSERT INTO purchase_order_items (purchase_order_id, product_id, ordered_quantity, unit_cost) VALUES ($1,$2,$3,$4)`,
            [orderId, item.productId, item.orderedQuantity, item.unitCost],
          );
        }
        await this.audit.log(
          {
            actorUserId: actorId,
            action: 'purchase_order.create',
            entityType: 'purchase_order',
            entityId: orderId,
            newValues: dto,
          },
          client,
        );
        return orderId;
      } catch (error) {
        mapDbError(error);
      }
    });
    return this.get(id);
  }

  async changeStatus(id: string, status: string, actorId: string) {
    const r = await this.db.query(
      `SELECT status FROM purchase_orders WHERE purchase_order_id = $1`,
      [id],
    );
    const current = r.rows[0];
    if (!current) throw new NotFoundException('Purchase order not found');
    if (!(NEXT_STATUS[current.status] ?? []).includes(status)) {
      throw new BadRequestException(
        `A ${current.status} purchase order cannot become ${status}`,
      );
    }
    await this.db.query(
      `UPDATE purchase_orders SET status = $2 WHERE purchase_order_id = $1`,
      [id, status],
    );
    await this.audit.log({
      actorUserId: actorId,
      action: 'purchase_order.status',
      entityType: 'purchase_order',
      entityId: id,
      oldValues: { status: current.status },
      newValues: { status },
    });
    return this.get(id);
  }
}
