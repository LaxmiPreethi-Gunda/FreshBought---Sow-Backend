import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../../lib/audit.service.js';
import { calcTax, round2, round3 } from '../../lib/money.js';
import { DatabaseService } from '../../database/database.service.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import {
  OrdersQuery,
  PackOrderDto,
  WeighOrderDto,
} from './dto/fulfilment.dto.js';
import { OrderStateService } from './order-state.service.js';

const CLOSED_ITEM_STATUSES = ['rejected', 'unavailable', 'refunded'];

@Injectable()
export class FulfilmentService {
  constructor(
    private readonly db: DatabaseService,
    private readonly state: OrderStateService,
    private readonly reservations: ReservationsService,
    private readonly audit: AuditService,
  ) {}

  async queue(query: OrdersQuery) {
    const where: string[] = ['TRUE'];
    const params: unknown[] = [];
    if (query.status) {
      params.push(query.status);
      where.push(`o.order_status = $${params.length}`);
    }
    if (query.deliveryDate) {
      params.push(query.deliveryDate);
      where.push(`sl.delivery_date = $${params.length}::date`);
    }
    const limit = query.limit ?? 50;
    const page = query.page ?? 1;
    params.push(limit, (page - 1) * limit);
    const r = await this.db.query(
      `SELECT o.order_id AS id, o.order_number AS "orderNumber", o.order_status AS status,
              o.estimated_subtotal AS "estimatedSubtotal", o.total_amount AS "totalAmount", o.placed_at AS "placedAt",
              u.full_name AS "customerName", sl.delivery_date::text AS "deliveryDate",
              to_char(sl.start_time,'HH24:MI') AS "slotStart", to_char(sl.end_time,'HH24:MI') AS "slotEnd",
              z.zone_name AS zone,
              (SELECT COUNT(*)::int FROM order_items oi WHERE oi.order_id = o.order_id) AS "itemCount",
              COUNT(*) OVER() AS total
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN slots sl ON sl.slot_id = o.slot_id
       LEFT JOIN zones z ON z.zone_id = sl.zone_id
       WHERE ${where.join(' AND ')}
       ORDER BY sl.delivery_date NULLS LAST, sl.start_time, o.placed_at
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    const total = r.rows.length ? Number(r.rows[0].total) : 0;
    return {
      items: r.rows.map(({ total: _t, ...row }) => row),
      total,
      page,
      limit,
    };
  }

  async getOrder(orderId: string) {
    const r = await this.db.query(
      `SELECT o.order_id AS id, o.order_number AS "orderNumber", o.order_status AS status,
              o.estimated_subtotal AS "estimatedSubtotal", o.final_subtotal AS "finalSubtotal",
              o.delivery_fee AS "deliveryFee", o.tax_amount AS "taxAmount", o.total_amount AS "totalAmount",
              o.authorization_ceiling AS "authorizationCeiling", o.weight_tolerance_percent AS "weightTolerancePercent",
              o.customer_consent AS "customerConsent", o.delivery_address_snapshot AS "deliveryAddress",
              o.placed_at AS "placedAt", o.cancel_reason AS "cancelReason",
              u.id AS "customerId", u.full_name AS "customerName", u.email AS "customerEmail", u.phone AS "customerPhone",
              sl.delivery_date::text AS "deliveryDate",
              to_char(sl.start_time,'HH24:MI') AS "slotStart", to_char(sl.end_time,'HH24:MI') AS "slotEnd"
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN slots sl ON sl.slot_id = o.slot_id
       WHERE o.order_id = $1`,
      [orderId],
    );
    const order = r.rows[0];
    if (!order) throw new NotFoundException('Order not found');

    const [itemsR, lotsR, exceptionsR, historyR] = await Promise.all([
      this.db.query(
        `SELECT oi.order_item_id AS id, oi.product_id AS "productId", oi.product_name_snapshot AS name,
                oi.sku_snapshot AS sku, oi.requested_quantity AS "requestedQuantity", oi.final_weight AS "finalWeight",
                oi.estimated_unit_price AS "unitPrice", oi.preparation_fee AS "prepFee", po.option_name AS "prepName",
                oi.line_total AS "lineTotal", oi.item_status AS "itemStatus", oi.prep_status AS "prepStatus",
                oi.qc_status AS "qcStatus", oi.substitution_preference AS "substitutionPreference",
                oi.substitution_status AS "substitutionStatus", oi.substitute_product_id AS "substituteProductId",
                oi.substitution_note AS "substitutionNote"
         FROM order_items oi LEFT JOIN prep_options po ON po.prep_option_id = oi.prep_option_id
         WHERE oi.order_id = $1 ORDER BY oi.created_at`,
        [orderId],
      ),
      this.db.query(
        `SELECT oil.order_item_id AS "orderItemId", l.lot_code AS "lotCode", oil.packed_weight AS "packedWeightKg"
         FROM order_item_lots oil JOIN order_items oi ON oi.order_item_id = oil.order_item_id JOIN lots l ON l.lot_id = oil.lot_id
         WHERE oi.order_id = $1`,
        [orderId],
      ),
      this.db.query(
        `SELECT exception_id AS id, exception_type AS type, description, status, order_item_id AS "orderItemId", created_at AS "createdAt"
         FROM order_exceptions WHERE order_id = $1 ORDER BY created_at DESC`,
        [orderId],
      ),
      this.db.query(
        `SELECT from_status AS "from", to_status AS "to", note, changed_by AS "changedBy", created_at AS "at"
         FROM order_status_history WHERE order_id = $1 ORDER BY created_at`,
        [orderId],
      ),
    ]);

    return {
      ...order,
      items: itemsR.rows.map((item) => ({
        ...item,
        lots: lotsR.rows.filter((l) => l.orderItemId === item.id),
      })),
      exceptions: exceptionsR.rows,
      history: historyR.rows,
    };
  }

  async accept(orderId: string, actorId: string) {
    return this.step(orderId, 'accepted', actorId, 'Order accepted');
  }
  async startPicking(orderId: string, actorId: string) {
    return this.step(orderId, 'picking', actorId, 'Picking started');
  }
  async markReady(orderId: string, actorId: string) {
    return this.step(
      orderId,
      'ready_for_dispatch',
      actorId,
      'Packed order is ready for the driver',
    );
  }

  private async step(
    orderId: string,
    to: 'accepted' | 'picking' | 'ready_for_dispatch',
    actorId: string,
    note: string,
  ) {
    const from = await this.db.withTransaction((client) =>
      this.state.transition(client, orderId, to, actorId, note),
    );
    return { orderId, from, status: to };
  }

  async markPicked(orderId: string, itemId: string, actorId: string) {
    return this.db.withTransaction(async (client) => {
      const order = await this.state.lockOrder(client, orderId);
      if (!['picking', 'preparing'].includes(order.order_status)) {
        throw new ConflictException(
          `Items can only be picked while the order is picking or preparing (now "${order.order_status}")`,
        );
      }
      const r = await client.query(
        `UPDATE order_items SET item_status = 'picked'
         WHERE order_item_id = $1 AND order_id = $2 AND item_status IN ('requested', 'reserved') RETURNING order_item_id`,
        [itemId, orderId],
      );
      if (!r.rows.length)
        throw new ConflictException(
          'This item cannot be marked as picked right now',
        );
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'order_item.picked',
          entityType: 'order_item',
          entityId: itemId,
        },
        client,
      );
      return { orderId, itemId, itemStatus: 'picked' };
    });
  }

  async setPrepStatus(
    orderId: string,
    itemId: string,
    prepStatus: string,
    actorId: string,
  ) {
    return this.db.withTransaction(async (client) => {
      const order = await this.state.lockOrder(client, orderId);
      if (!['picking', 'preparing'].includes(order.order_status)) {
        throw new ConflictException(
          `Preparation can only be updated while picking or preparing (now "${order.order_status}")`,
        );
      }
      const r = await client.query(
        `UPDATE order_items SET prep_status = $3 WHERE order_item_id = $1 AND order_id = $2 RETURNING order_item_id`,
        [itemId, orderId, prepStatus],
      );
      if (!r.rows.length) throw new NotFoundException('Order item not found');
      if (prepStatus === 'in_progress' && order.order_status === 'picking') {
        await this.state.transition(
          client,
          orderId,
          'preparing',
          actorId,
          'Cleaning / cutting started',
        );
      }
      return { orderId, itemId, prepStatus };
    });
  }

  async weigh(orderId: string, dto: WeighOrderDto, actorId: string) {
    return this.db.withTransaction(async (client) => {
      const order = await this.state.lockOrder(client, orderId);
      if (!['picking', 'preparing'].includes(order.order_status)) {
        throw new ConflictException(
          `Weighing is only allowed while picking or preparing (now "${order.order_status}")`,
        );
      }

      for (const line of dto.items) {
        const itemR = await client.query(
          `SELECT oi.order_item_id, oi.product_id, oi.requested_quantity, oi.estimated_unit_price,
                  COALESCE(oi.preparation_fee, 0) AS prep_fee, oi.item_status, p.pricing_basis
           FROM order_items oi JOIN products p ON p.product_id = oi.product_id
           WHERE oi.order_item_id = $1 AND oi.order_id = $2 FOR UPDATE OF oi`,
          [line.orderItemId, orderId],
        );
        const item = itemR.rows[0];
        if (!item)
          throw new NotFoundException(
            `Item ${line.orderItemId} is not part of this order`,
          );
        if (
          [...CLOSED_ITEM_STATUSES, 'substituted_pending_approval'].includes(
            item.item_status,
          )
        ) {
          throw new ConflictException(
            `This item is "${item.item_status}" and cannot be weighed`,
          );
        }
        const lotsTotal = round3(
          line.lots.reduce((sum, lot) => sum + lot.weight, 0),
        );
        if (Math.abs(lotsTotal - line.finalWeight) > 0.0015) {
          throw new BadRequestException(
            `Lot weights (${lotsTotal} kg) must add up to final weight (${line.finalWeight} kg)`,
          );
        }
        for (const entry of line.lots) {
          const lotR = await client.query(
            `SELECT product_id, lot_status, qc_status FROM lots WHERE lot_id = $1 AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)`,
            [entry.lotId],
          );
          const lot = lotR.rows[0];
          if (!lot || lot.product_id !== item.product_id)
            throw new BadRequestException(
              'That lot does not exist or belongs to another product',
            );
          if (lot.lot_status !== 'available' || lot.qc_status !== 'passed') {
            throw new BadRequestException(
              `That lot is "${lot.lot_status}" and cannot be used for orders`,
            );
          }
        }
        await client.query(
          `DELETE FROM order_item_lots WHERE order_item_id = $1`,
          [line.orderItemId],
        );
        for (const entry of line.lots) {
          await client.query(
            `INSERT INTO order_item_lots (order_item_id, lot_id, packed_weight, packed_by) VALUES ($1,$2,$3,$4)`,
            [line.orderItemId, entry.lotId, entry.weight, actorId],
          );
        }
        const priceQty =
          item.pricing_basis === 'per_kg'
            ? line.finalWeight
            : Number(item.requested_quantity);
        const lineTotal = round2(
          priceQty * Number(item.estimated_unit_price) + Number(item.prep_fee),
        );
        await client.query(
          `UPDATE order_items SET final_weight = $2, final_unit_price = estimated_unit_price, line_total = $3, item_status = 'weighed' WHERE order_item_id = $1`,
          [line.orderItemId, line.finalWeight, lineTotal],
        );
      }

      const pendingR = await client.query(
        `SELECT COUNT(*)::int AS n FROM order_items
         WHERE order_id = $1 AND item_status NOT IN ('weighed','fulfilled','rejected','unavailable','refunded')`,
        [orderId],
      );
      if (pendingR.rows[0].n > 0)
        return {
          orderId,
          status: order.order_status,
          remainingItems: pendingR.rows[0].n,
        };

      const sumsR = await client.query(
        `SELECT COALESCE(SUM(line_total),0) AS subtotal FROM order_items WHERE order_id = $1 AND item_status = 'weighed'`,
        [orderId],
      );
      const finalSubtotal = round2(Number(sumsR.rows[0].subtotal));
      const deliveryFee = Number(order.delivery_fee);
      const tax = calcTax(finalSubtotal + deliveryFee);
      const total = round2(finalSubtotal + deliveryFee + tax);

      if (
        order.authorization_ceiling !== null &&
        total > Number(order.authorization_ceiling)
      ) {
        throw new ConflictException({
          message: 'Final amount exceeds the maximum the customer agreed to.',
          finalTotal: total,
          authorizationCeiling: Number(order.authorization_ceiling),
        });
      }
      await client.query(
        `UPDATE orders SET final_subtotal = $2, tax_amount = $3, total_amount = $4 WHERE order_id = $1`,
        [orderId, finalSubtotal, tax, total],
      );
      await this.state.transition(
        client,
        orderId,
        'weighed',
        actorId,
        'All items weighed',
      );
      return {
        orderId,
        status: 'weighed',
        finalSubtotal,
        deliveryFee,
        tax,
        finalTotal: total,
      };
    });
  }

  async pack(orderId: string, dto: PackOrderDto, actorId: string) {
    return this.db.withTransaction(async (client) => {
      const order = await this.state.lockOrder(client, orderId);
      if (order.order_status !== 'weighed') {
        throw new ConflictException(
          `Only a weighed order can be packed (now "${order.order_status}")`,
        );
      }
      if (!dto.qcPassed)
        throw new BadRequestException(
          'The quality check must pass before packing.',
        );

      const packedR = await client.query(
        `SELECT oil.order_item_lot_id, oil.lot_id, oil.packed_weight, oi.product_id
         FROM order_item_lots oil JOIN order_items oi ON oi.order_item_id = oil.order_item_id
         WHERE oi.order_id = $1 AND oi.item_status = 'weighed' ORDER BY oil.lot_id`,
        [orderId],
      );

      await this.reservations.release(client, { orderId }, 'released', actorId);

      for (const line of packedR.rows) {
        const lotR = await client.query(
          `SELECT lot_code, available_quantity FROM lots WHERE lot_id = $1 FOR UPDATE`,
          [line.lot_id],
        );
        const lot = lotR.rows[0];
        if (Number(lot.available_quantity) < Number(line.packed_weight)) {
          throw new ConflictException(
            `Lot ${lot.lot_code} only has ${lot.available_quantity} kg left`,
          );
        }
        try {
          await client.query(
            `UPDATE lots SET available_quantity = available_quantity - $2::numeric,
                 lot_status = CASE WHEN available_quantity - $2::numeric <= 0 THEN 'depleted' ELSE lot_status END
             WHERE lot_id = $1`,
            [line.lot_id, line.packed_weight],
          );
        } catch (e: any) {
          if (e?.code === '23514')
            throw new ConflictException(
              `Lot ${lot.lot_code} does not have enough unreserved stock`,
            );
          throw e;
        }
        await client.query(
          `INSERT INTO inventory_movements (lot_id, product_id, movement_type, quantity_delta, cause, reference_id, actor_user_id, idempotency_token)
           VALUES ($1,$2,'sale',$3,'Packed for order',$4,$5,$6)`,
          [
            line.lot_id,
            line.product_id,
            -Number(line.packed_weight),
            orderId,
            actorId,
            `sale:${line.order_item_lot_id}`,
          ],
        );
      }

      await client.query(
        `UPDATE order_items SET item_status = 'fulfilled', qc_status = 'passed' WHERE order_id = $1 AND item_status = 'weighed'`,
        [orderId],
      );
      const missingR = await client.query(
        `SELECT order_item_id AS id, product_name_snapshot AS name FROM order_items WHERE order_id = $1 AND item_status IN ('rejected','unavailable')`,
        [orderId],
      );
      for (const item of missingR.rows) {
        await client.query(
          `INSERT INTO order_exceptions (order_id, order_item_id, exception_type, description, raised_by)
           SELECT $1::uuid,$2::uuid,'out_of_stock'::varchar,$3::text,$4::uuid
           WHERE NOT EXISTS (SELECT 1 FROM order_exceptions WHERE order_item_id = $2 AND exception_type = 'out_of_stock')`,
          [orderId, item.id, `${item.name} could not be supplied`, actorId],
        );
      }
      await this.state.transition(
        client,
        orderId,
        'packed',
        actorId,
        dto.sealCode ? `Sealed, seal ${dto.sealCode}` : 'Packed and sealed',
      );
      return {
        orderId,
        status: 'packed',
        partial: missingR.rows.length > 0,
        unfulfilledItems: missingR.rows,
      };
    });
  }

  async cancelOrder(orderId: string, reason: string, actorId: string) {
    return this.db.withTransaction(async (client) => {
      const order = await this.state.lockOrder(client, orderId);
      if (!this.state.canMove(order.order_status, 'cancelled')) {
        throw new ConflictException(
          `An order that is "${order.order_status}" can no longer be cancelled`,
        );
      }
      await this.reservations.release(
        client,
        { orderId },
        'cancelled',
        actorId,
      );
      if (order.slot_id) {
        await client.query(
          `UPDATE slots SET booked_count = GREATEST(booked_count - 1, 0) WHERE slot_id = $1`,
          [order.slot_id],
        );
      }
      await client.query(
        `UPDATE orders SET cancel_reason = $2, cancelled_at = NOW() WHERE order_id = $1`,
        [orderId, reason],
      );
      await this.state.transition(
        client,
        orderId,
        'cancelled',
        actorId,
        reason,
      );
      return {
        orderId,
        previousStatus: order.order_status,
        status: 'cancelled',
        refundMayBeNeeded: !['draft', 'payment_pending'].includes(
          order.order_status,
        ),
      };
    });
  }
}
