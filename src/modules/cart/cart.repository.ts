import { Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service.js';

/** All SQL for the cart lives here. Always parameterized. */
@Injectable()
export class CartRepository {
  constructor(private readonly db: DatabaseService) {}

  async getOrCreateActiveCart(userId: string, client: PoolClient) {
    await client.query(
      `INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) WHERE status = 'active' DO NOTHING`,
      [userId],
    );
    const r = await client.query(
      `SELECT * FROM carts WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );
    return r.rows[0]!;
  }

  lockCart(cartId: string, client: PoolClient) {
    return client.query(
      'SELECT cart_id FROM carts WHERE cart_id = $1 FOR UPDATE',
      [cartId],
    );
  }

  async getProduct(productId: string, client: PoolClient) {
    const r = await client.query(
      `SELECT p.product_id, p.product_name, p.is_available, p.pricing_basis, p.base_price, p.weight_step, p.attributes, p.unit,
              COALESCE(s.stock_kg, 0) AS stock_kg
         FROM products p LEFT JOIN product_stock s ON s.product_id = p.product_id
        WHERE p.product_id = $1`,
      [productId],
    );
    return r.rows[0] ?? null;
  }

  async getVariant(variantId: string, productId: string, client: PoolClient) {
    const r = await client.query(
      'SELECT variant_id, is_available FROM variants WHERE variant_id = $1 AND product_id = $2',
      [variantId, productId],
    );
    return r.rows[0] ?? null;
  }

  async getPrepOption(optionId: string, productId: string, client: PoolClient) {
    const r = await client.query(
      'SELECT prep_option_id, is_available FROM prep_options WHERE prep_option_id = $1 AND product_id = $2',
      [optionId, productId],
    );
    return r.rows[0] ?? null;
  }

  async unitPrice(
    productId: string,
    variantId: string | null,
    client: PoolClient,
  ): Promise<number> {
    const r = await client.query(
      `SELECT (p.base_price + COALESCE(v.price_adjustment, 0))::numeric(10,2) AS price
         FROM products p LEFT JOIN variants v ON v.variant_id = $2 AND v.product_id = p.product_id
        WHERE p.product_id = $1`,
      [productId, variantId],
    );
    return Number(r.rows[0]?.price ?? 0);
  }

  async findLine(
    cartId: string,
    productId: string,
    variantId: string | null,
    prepOptionId: string | null,
    client: PoolClient,
  ) {
    const r = await client.query(
      `SELECT * FROM cart_items
        WHERE cart_id = $1 AND product_id = $2
          AND variant_id IS NOT DISTINCT FROM $3 AND prep_option_id IS NOT DISTINCT FROM $4`,
      [cartId, productId, variantId, prepOptionId],
    );
    return r.rows[0] ?? null;
  }

  async getLineForUser(itemId: string, userId: string, client: PoolClient) {
    const r = await client.query(
      `SELECT ci.* FROM cart_items ci JOIN carts ca ON ca.cart_id = ci.cart_id
        WHERE ci.cart_item_id = $1 AND ca.user_id = $2 AND ca.status = 'active'`,
      [itemId, userId],
    );
    return r.rows[0] ?? null;
  }

  async countLines(cartId: string, client: PoolClient): Promise<number> {
    const r = await client.query(
      'SELECT COUNT(*)::int AS n FROM cart_items WHERE cart_id = $1',
      [cartId],
    );
    return r.rows[0]?.n ?? 0;
  }

  insertLine(
    cartId: string,
    productId: string,
    variantId: string | null,
    prepOptionId: string | null,
    quantity: number,
    estimatedWeight: number | null,
    unitPrice: number,
    substitution: string,
    client: PoolClient,
  ) {
    return client.query(
      `INSERT INTO cart_items (cart_id, product_id, variant_id, prep_option_id, requested_quantity,
                               estimated_weight, estimated_unit_price, substitution_preference)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        cartId,
        productId,
        variantId,
        prepOptionId,
        quantity,
        estimatedWeight,
        unitPrice,
        substitution,
      ],
    );
  }

  updateLine(
    itemId: string,
    quantity: number,
    estimatedWeight: number | null,
    prepOptionId: string | null,
    unitPrice: number,
    substitution: string,
    client: PoolClient,
  ) {
    return client.query(
      `UPDATE cart_items SET requested_quantity = $2, estimated_weight = $3, prep_option_id = $4,
              estimated_unit_price = $5, substitution_preference = $6, updated_at = CURRENT_TIMESTAMP
        WHERE cart_item_id = $1`,
      [
        itemId,
        quantity,
        estimatedWeight,
        prepOptionId,
        unitPrice,
        substitution,
      ],
    );
  }

  deleteLine(itemId: string, client: PoolClient) {
    return client.query('DELETE FROM cart_items WHERE cart_item_id = $1', [
      itemId,
    ]);
  }

  clear(cartId: string, client: PoolClient) {
    return client.query('DELETE FROM cart_items WHERE cart_id = $1', [cartId]);
  }

  setSubstitutionForAll(cartId: string, pref: string, client: PoolClient) {
    return client.query(
      'UPDATE cart_items SET substitution_preference = $2, updated_at = CURRENT_TIMESTAMP WHERE cart_id = $1',
      [cartId, pref],
    );
  }

  syncPrice(itemId: string, price: number, client: PoolClient) {
    return client.query(
      'UPDATE cart_items SET estimated_unit_price = $2, updated_at = CURRENT_TIMESTAMP WHERE cart_item_id = $1',
      [itemId, price],
    );
  }

  saveSubtotal(cartId: string, subtotal: number, client: PoolClient) {
    return client.query(
      'UPDATE carts SET estimated_subtotal = $2, updated_at = CURRENT_TIMESTAMP WHERE cart_id = $1',
      [cartId, subtotal],
    );
  }

  async listLines(cartId: string, client: PoolClient) {
    const r = await client.query(
      `SELECT ci.cart_item_id, ci.product_id, ci.variant_id, ci.prep_option_id, ci.requested_quantity,
              ci.estimated_unit_price AS stored_unit_price, ci.substitution_preference,
              p.product_name, p.slug, p.sku, p.unit, p.is_available AS product_available,
              (p.base_price + COALESCE(v.price_adjustment, 0))::numeric(10,2) AS current_unit_price,
              v.variant_name, v.is_available AS variant_available,
              po.option_name AS prep_name, COALESCE(po.preparation_fee, 0) AS prep_fee, po.is_available AS prep_available,
              img.url AS image_url, COALESCE(s.stock_kg, 0) AS stock_kg
         FROM cart_items ci
         JOIN products p ON p.product_id = ci.product_id
         LEFT JOIN variants v ON v.variant_id = ci.variant_id
         LEFT JOIN prep_options po ON po.prep_option_id = ci.prep_option_id
         LEFT JOIN LATERAL (SELECT url FROM product_images WHERE product_id = p.product_id
                             ORDER BY is_primary DESC, sort_order, created_at LIMIT 1) img ON TRUE
         LEFT JOIN product_stock s ON s.product_id = p.product_id
        WHERE ci.cart_id = $1
        ORDER BY ci.created_at, ci.cart_item_id`,
      [cartId],
    );
    return r.rows;
  }
}
