import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import { round3 } from '../../lib/money.js';

export interface ReserveInput {
  userId: string;
  items: { productId: string; quantity: number }[];
  cartId?: string;
  orderId?: string;
  idempotencyKey: string;
  ttlMinutes?: number;
}

export interface ReservationResult {
  reservationId: string;
  lotId: string;
  productId: string;
  quantity: number;
}

export interface ReleaseFilter {
  orderId?: string;
  cartId?: string;
  productId?: string;
  reservationId?: string;
}

@Injectable()
export class ReservationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReservationsService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly db: DatabaseService) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      this.expireStale().catch((e: Error) =>
        this.logger.error(`Expiring reservations failed: ${e.message}`),
      );
    }, 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ── reserve ──────────────────────────────────────────────────────────────────

  async reserve(
    client: PoolClient,
    input: ReserveInput,
  ): Promise<ReservationResult[]> {
    const alreadyR = await client.query(
      `SELECT reservation_id AS "reservationId", lot_id AS "lotId", product_id AS "productId", reserved_quantity AS quantity
       FROM reservations WHERE idempotency_token LIKE $1`,
      [`${input.idempotencyKey}:%`],
    );
    if (alreadyR.rows.length > 0) return alreadyR.rows;

    const wanted = new Map<string, number>();
    for (const item of input.items) {
      wanted.set(
        item.productId,
        round3((wanted.get(item.productId) ?? 0) + item.quantity),
      );
    }
    const productIds = [...wanted.keys()].sort();
    const ttl =
      input.ttlMinutes ?? Number(process.env.RESERVATION_TTL_MINUTES ?? 15);
    const results: ReservationResult[] = [];

    for (const productId of productIds) {
      let remaining = wanted.get(productId)!;

      const lotsR = await client.query(
        `SELECT lot_id, available_quantity, reserved_quantity
         FROM lots
         WHERE product_id = $1 AND lot_status = 'available' AND qc_status = 'passed'
           AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
           AND available_quantity - reserved_quantity > 0
         ORDER BY expiry_date NULLS LAST, received_at
         FOR UPDATE`,
        [productId],
      );

      for (const lot of lotsR.rows) {
        if (remaining <= 0) break;
        const take = Math.min(
          round3(
            Number(lot.available_quantity) - Number(lot.reserved_quantity),
          ),
          remaining,
        );
        if (take <= 0) continue;

        await client.query(
          `UPDATE lots SET reserved_quantity = reserved_quantity + $2 WHERE lot_id = $1`,
          [lot.lot_id, take],
        );
        const resR = await client.query(
          `INSERT INTO reservations (lot_id, product_id, user_id, cart_id, order_id, reserved_quantity, expires_at, idempotency_token)
           VALUES ($1,$2,$3,$4,$5,$6, NOW() + make_interval(mins => $7), $8)
           RETURNING reservation_id`,
          [
            lot.lot_id,
            productId,
            input.userId,
            input.cartId ?? null,
            input.orderId ?? null,
            take,
            ttl,
            `${input.idempotencyKey}:${productId}:${lot.lot_id}`,
          ],
        );
        await client.query(
          `INSERT INTO inventory_movements (lot_id, product_id, movement_type, quantity_delta, cause, reference_id, actor_user_id, idempotency_token)
           VALUES ($1,$2,'reservation',$3,'Stock reserved at checkout',$4,$5,$6)
           ON CONFLICT (idempotency_token) DO NOTHING`,
          [
            lot.lot_id,
            productId,
            -take,
            input.orderId ?? input.cartId ?? null,
            input.userId,
            `reserve:${resR.rows[0].reservation_id}`,
          ],
        );
        results.push({
          reservationId: resR.rows[0].reservation_id,
          lotId: lot.lot_id,
          productId,
          quantity: take,
        });
        remaining = round3(remaining - take);
      }

      if (remaining > 0.0005) {
        const filled = round3(wanted.get(productId)! - remaining);
        throw new ConflictException({
          message: 'Not enough stock available',
          productId,
          requested: wanted.get(productId),
          available: filled,
        });
      }
    }
    return results;
  }

  // ── confirm ──────────────────────────────────────────────────────────────────

  async confirmForOrder(
    client: PoolClient,
    cartId: string,
    orderId: string,
  ): Promise<void> {
    await client.query(
      `UPDATE reservations SET order_id = $2, status = 'confirmed', expires_at = NULL
       WHERE cart_id = $1 AND status = 'active'`,
      [cartId, orderId],
    );
  }

  async confirmByKey(
    client: PoolClient,
    idempotencyKey: string,
  ): Promise<void> {
    await client.query(
      `UPDATE reservations SET status = 'confirmed', expires_at = NULL
       WHERE idempotency_token LIKE $1 AND status = 'active'`,
      [`${idempotencyKey}:%`],
    );
  }

  // ── release ──────────────────────────────────────────────────────────────────

  async release(
    client: PoolClient,
    filter: ReleaseFilter,
    newStatus: 'released' | 'cancelled' | 'expired' = 'released',
    actorId?: string,
  ): Promise<number> {
    const where: string[] = [`status IN ('active', 'confirmed')`];
    const params: unknown[] = [];
    if (filter.orderId) {
      params.push(filter.orderId);
      where.push(`order_id = $${params.length}`);
    }
    if (filter.cartId) {
      params.push(filter.cartId);
      where.push(`cart_id = $${params.length}`);
    }
    if (filter.productId) {
      params.push(filter.productId);
      where.push(`product_id = $${params.length}`);
    }
    if (filter.reservationId) {
      params.push(filter.reservationId);
      where.push(`reservation_id = $${params.length}`);
    }
    if (!params.length) throw new Error('release() needs at least one filter');

    const rowsR = await client.query(
      `SELECT reservation_id, lot_id, product_id, reserved_quantity, COALESCE(order_id, cart_id) AS reference_id
       FROM reservations WHERE ${where.join(' AND ')} ORDER BY lot_id FOR UPDATE`,
      params,
    );
    await this.releaseRows(client, rowsR.rows, newStatus, actorId);
    return rowsR.rows.length;
  }

  async expireStale(): Promise<number> {
    return this.db.withTransaction(async (client) => {
      const rowsR = await client.query(
        `SELECT reservation_id, lot_id, product_id, reserved_quantity, COALESCE(order_id, cart_id) AS reference_id
         FROM reservations WHERE status = 'active' AND expires_at < NOW()
         ORDER BY lot_id FOR UPDATE SKIP LOCKED`,
      );
      await this.releaseRows(client, rowsR.rows, 'expired');
      return rowsR.rows.length;
    });
  }

  private async releaseRows(
    client: PoolClient,
    rows: any[],
    newStatus: string,
    actorId?: string,
  ) {
    for (const row of rows) {
      await client.query(
        `UPDATE lots SET reserved_quantity = GREATEST(reserved_quantity - $2, 0) WHERE lot_id = $1`,
        [row.lot_id, row.reserved_quantity],
      );
      await client.query(
        `UPDATE reservations SET status = $2 WHERE reservation_id = $1`,
        [row.reservation_id, newStatus],
      );
      await client.query(
        `INSERT INTO inventory_movements (lot_id, product_id, movement_type, quantity_delta, cause, reference_id, actor_user_id, idempotency_token)
         VALUES ($1,$2,'reservation_release',$3,$4,$5,$6,$7)
         ON CONFLICT (idempotency_token) DO NOTHING`,
        [
          row.lot_id,
          row.product_id,
          row.reserved_quantity,
          `Reservation ${newStatus}`,
          row.reference_id,
          actorId ?? null,
          `release:${row.reservation_id}`,
        ],
      );
    }
  }
}
