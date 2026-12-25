import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AuditService } from '../../lib/audit.service.js';
import { mapDbError } from '../../lib/pg-errors.js';
import { round3 } from '../../lib/money.js';
import { DatabaseService } from '../../database/database.service.js';
import {
  AdjustStockDto,
  LotsQuery,
  MovementsQuery,
  QualityCheckDto,
  ReceiveLotDto,
} from './dto/inventory.dto.js';

const LOT_COLS = `
  l.lot_id AS id, l.lot_code AS "lotCode", l.product_id AS "productId", p.product_name AS "productName",
  img.url AS "imageUrl",
  l.supplier_id AS "supplierId", s.supplier_name AS "supplierName",
  l.received_quantity AS "receivedQuantity", l.available_quantity AS "availableQuantity",
  l.reserved_quantity AS "reservedQuantity", (l.available_quantity - l.reserved_quantity) AS "sellableQuantity",
  l.qc_status AS "qcStatus", l.lot_status AS "lotStatus", l.expiry_date::text AS "expiryDate",
  l.storage_location AS "storageLocation", l.origin_country AS "originCountry",
  l.source, l.received_at AS "receivedAt"`;

const LOT_FROM = `FROM lots l
  JOIN products p ON p.product_id = l.product_id
  JOIN suppliers s ON s.supplier_id = l.supplier_id
  LEFT JOIN LATERAL (
    SELECT url FROM product_images WHERE product_id = p.product_id
    ORDER BY is_primary DESC, sort_order, created_at LIMIT 1
  ) img ON TRUE`;

@Injectable()
export class LotsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list(query: LotsQuery) {
    const where: string[] = ['TRUE'];
    const params: unknown[] = [];
    if (query.productId) {
      params.push(query.productId);
      where.push(`l.product_id = $${params.length}`);
    }
    if (query.status) {
      params.push(query.status);
      where.push(`l.lot_status = $${params.length}`);
    }
    if (query.qcStatus) {
      params.push(query.qcStatus);
      where.push(`l.qc_status = $${params.length}`);
    }
    const limit = query.limit ?? 50;
    params.push(limit, ((query.page ?? 1) - 1) * limit);
    const r = await this.db.query(
      `SELECT ${LOT_COLS} ${LOT_FROM} WHERE ${where.join(' AND ')}
       ORDER BY l.received_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return r.rows;
  }

  async get(id: string) {
    const r = await this.db.query(
      `SELECT ${LOT_COLS} ${LOT_FROM} WHERE l.lot_id = $1`,
      [id],
    );
    const lot = r.rows[0];
    if (!lot) throw new NotFoundException('Lot not found');
    const checks = await this.db.query(
      `SELECT check_id AS id, result, temperature_celsius AS "temperatureCelsius", condition_notes AS notes,
              checked_by AS "checkedBy", checked_at AS "checkedAt"
       FROM lot_quality_checks WHERE lot_id = $1 ORDER BY checked_at DESC`,
      [id],
    );
    const movements = await this.movements({ lotId: id, limit: 100 });
    return { ...lot, qualityChecks: checks.rows, movements };
  }

  async stockByProduct() {
    const r = await this.db.query(
      `SELECT p.product_id AS "productId", p.product_name AS "productName",
              img.url AS "imageUrl",
              COALESCE(ps.sellable_quantity, 0) AS "sellableQuantity",
              COALESCE((SELECT SUM(l.reserved_quantity) FROM lots l WHERE l.product_id = p.product_id), 0) AS "reservedQuantity",
              COALESCE((SELECT SUM(l.available_quantity) FROM lots l WHERE l.product_id = p.product_id AND l.lot_status = 'quality_hold'), 0) AS "onQualityHold"
       FROM products p
       LEFT JOIN product_stock ps ON ps.product_id = p.product_id
       LEFT JOIN LATERAL (
         SELECT url FROM product_images WHERE product_id = p.product_id
         ORDER BY is_primary DESC, sort_order, created_at LIMIT 1
       ) img ON TRUE
       ORDER BY p.product_name`,
    );
    return r.rows;
  }

  async movements(query: MovementsQuery) {
    const where: string[] = ['TRUE'];
    const params: unknown[] = [];
    if (query.lotId) {
      params.push(query.lotId);
      where.push(`m.lot_id = $${params.length}`);
    }
    if (query.productId) {
      params.push(query.productId);
      where.push(`m.product_id = $${params.length}`);
    }
    params.push(query.limit ?? 100);
    const r = await this.db.query(
      `SELECT m.movement_id AS id, l.lot_code AS "lotCode", m.movement_type AS type,
              m.quantity_delta AS "quantityDelta", m.cause, m.reference_id AS "referenceId",
              m.actor_user_id AS "actorUserId", m.created_at AS "createdAt"
       FROM inventory_movements m JOIN lots l ON l.lot_id = m.lot_id
       WHERE ${where.join(' AND ')} ORDER BY m.created_at DESC LIMIT $${params.length}`,
      params,
    );
    return r.rows;
  }

  async receive(dto: ReceiveLotDto, actorId: string) {
    const lotId = await this.db.withTransaction(async (client) => {
      try {
        const r = await client.query(
          `INSERT INTO lots (purchase_order_item_id, product_id, supplier_id, lot_code, source, origin_country,
                             received_quantity, available_quantity, expiry_date, storage_location, provenance)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8,$9,$10::jsonb) RETURNING lot_id`,
          [
            dto.purchaseOrderItemId ?? null,
            dto.productId,
            dto.supplierId,
            dto.lotCode,
            dto.source ?? null,
            dto.originCountry ?? null,
            dto.receivedQuantity,
            dto.expiryDate ?? null,
            dto.storageLocation ?? null,
            JSON.stringify(dto.provenance ?? {}),
          ],
        );
        const lotId = r.rows[0].lot_id as string;
        await client.query(
          `INSERT INTO inventory_movements (lot_id, product_id, movement_type, quantity_delta, cause, reference_id, actor_user_id, idempotency_token)
           VALUES ($1,$2,'purchase_received',$3,'Stock received',$4,$5,$6)`,
          [
            lotId,
            dto.productId,
            dto.receivedQuantity,
            dto.purchaseOrderItemId ?? null,
            actorId,
            `recv:${lotId}`,
          ],
        );
        if (dto.purchaseOrderItemId) {
          const itemR = await client.query(
            `UPDATE purchase_order_items SET received_quantity = received_quantity + $2
             WHERE purchase_order_item_id = $1 RETURNING purchase_order_id`,
            [dto.purchaseOrderItemId, dto.receivedQuantity],
          );
          if (!itemR.rows[0])
            throw new BadRequestException('Purchase order item not found');
          const progR = await client.query(
            `SELECT BOOL_AND(received_quantity >= ordered_quantity) AS done FROM purchase_order_items WHERE purchase_order_id = $1`,
            [itemR.rows[0].purchase_order_id],
          );
          await client.query(
            `UPDATE purchase_orders SET status = $2, received_date = CASE WHEN $2 = 'received' THEN NOW() ELSE received_date END WHERE purchase_order_id = $1`,
            [
              itemR.rows[0].purchase_order_id,
              progR.rows[0].done ? 'received' : 'partially_received',
            ],
          );
        }
        await this.audit.log(
          {
            actorUserId: actorId,
            action: 'lot.receive',
            entityType: 'lot',
            entityId: lotId,
            newValues: dto,
          },
          client,
        );
        return lotId;
      } catch (error) {
        if (error instanceof BadRequestException) throw error;
        mapDbError(error);
      }
    });
    return this.get(lotId);
  }

  async qualityCheck(lotId: string, dto: QualityCheckDto, actorId: string) {
    await this.db.withTransaction(async (client) => {
      const r = await client.query(
        `SELECT lot_status, qc_status FROM lots WHERE lot_id = $1 FOR UPDATE`,
        [lotId],
      );
      const lot = r.rows[0];
      if (!lot) throw new NotFoundException('Lot not found');
      if (
        ['recalled', 'disposed', 'expired', 'depleted'].includes(lot.lot_status)
      ) {
        throw new ConflictException(
          `A ${lot.lot_status} lot cannot be checked again`,
        );
      }
      await client.query(
        `INSERT INTO lot_quality_checks (lot_id, checked_by, temperature_celsius, condition_notes, result) VALUES ($1,$2,$3,$4,$5)`,
        [
          lotId,
          actorId,
          dto.temperatureCelsius ?? null,
          dto.notes ?? null,
          dto.result,
        ],
      );
      const newLotStatus =
        dto.result === 'passed'
          ? 'available'
          : dto.result === 'failed'
            ? 'rejected'
            : 'quality_hold';
      await client.query(
        `UPDATE lots SET qc_status = $2, lot_status = $3 WHERE lot_id = $1`,
        [lotId, dto.result, newLotStatus],
      );
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'lot.quality_check',
          entityType: 'lot',
          entityId: lotId,
          oldValues: lot,
          newValues: { qcStatus: dto.result, lotStatus: newLotStatus },
        },
        client,
      );
    });
    return this.get(lotId);
  }

  async adjust(lotId: string, dto: AdjustStockDto, actorId: string) {
    if (dto.quantityDelta === 0)
      throw new BadRequestException('The change cannot be zero');
    if (dto.type === 'damage' && dto.quantityDelta > 0)
      throw new BadRequestException(
        'Damage must remove stock (use a negative number)',
      );
    if (dto.type === 'return' && dto.quantityDelta < 0)
      throw new BadRequestException(
        'A return must add stock (use a positive number)',
      );
    await this.db.withTransaction(async (client) => {
      const r = await client.query(
        `SELECT product_id, lot_status, qc_status, available_quantity, reserved_quantity FROM lots WHERE lot_id = $1 FOR UPDATE`,
        [lotId],
      );
      const lot = r.rows[0];
      if (!lot) throw new NotFoundException('Lot not found');
      const newAvailable = round3(
        Number(lot.available_quantity) + dto.quantityDelta,
      );
      if (newAvailable < 0)
        throw new BadRequestException(
          'Not enough stock in this lot for that change',
        );
      if (newAvailable < Number(lot.reserved_quantity)) {
        throw new ConflictException(
          `${lot.reserved_quantity} kg of this lot is reserved. Release or pack those orders first.`,
        );
      }
      let newLotStatus = lot.lot_status;
      if (newAvailable === 0) newLotStatus = 'depleted';
      else if (lot.lot_status === 'depleted' && lot.qc_status === 'passed')
        newLotStatus = 'available';
      await client.query(
        `UPDATE lots SET available_quantity = $2, lot_status = $3 WHERE lot_id = $1`,
        [lotId, newAvailable, newLotStatus],
      );
      await client.query(
        `INSERT INTO inventory_movements (lot_id, product_id, movement_type, quantity_delta, cause, actor_user_id, idempotency_token)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          lotId,
          lot.product_id,
          dto.type,
          dto.quantityDelta,
          dto.cause,
          actorId,
          `adj:${lotId}:${randomUUID()}`,
        ],
      );
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'lot.adjust',
          entityType: 'lot',
          entityId: lotId,
          oldValues: { availableQuantity: lot.available_quantity },
          newValues: { availableQuantity: newAvailable, ...dto },
        },
        client,
      );
    });
    return this.get(lotId);
  }

  async recall(lotId: string, reason: string, actorId: string) {
    const result = await this.db.withTransaction(async (client) => {
      const r = await client.query(
        `SELECT lot_status FROM lots WHERE lot_id = $1 FOR UPDATE`,
        [lotId],
      );
      const lot = r.rows[0];
      if (!lot) throw new NotFoundException('Lot not found');
      await client.query(
        `UPDATE lots SET lot_status = 'recalled' WHERE lot_id = $1`,
        [lotId],
      );
      const resR = await client.query(
        `SELECT COUNT(*)::int AS n FROM reservations WHERE lot_id = $1 AND status IN ('active', 'confirmed')`,
        [lotId],
      );
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'lot.recall',
          entityType: 'lot',
          entityId: lotId,
          oldValues: lot,
          newValues: { lotStatus: 'recalled', reason },
        },
        client,
      );
      return { openReservations: resR.rows[0].n as number };
    });
    return {
      lotId,
      lotStatus: 'recalled',
      openReservations: result.openReservations,
      next: `Call GET /admin/traceability/recall/{lotCode} to list affected orders and customers.`,
    };
  }
}
