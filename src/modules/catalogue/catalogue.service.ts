import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import { UUID_RE } from '../../lib/sql.util.js';
import { toProductDto } from './product.mapper.js';
import { ListProductsQuery } from './catalogue.dto.js';

export const PRODUCT_SELECT = `
  SELECT p.product_id AS id, p.slug, p.sku, p.product_name AS name, p.description, p.species, p.unit,
         p.pricing_basis, p.base_price, p.weight_step, p.attributes, p.is_available, p.created_at,
         c.name AS category, c.slug AS category_slug,
         img.url AS image_url, img.alt_text AS image_alt,
         COALESCE(s.stock_kg, 0) AS stock_kg, COALESCE(s.stock_status, 'out') AS stock_status,
         COALESCE((SELECT array_agg(po.option_name ORDER BY po.sort_order, po.option_name)
                     FROM prep_options po WHERE po.product_id = p.product_id AND po.is_available), '{}') AS prep
    FROM products p
    LEFT JOIN categories c ON c.category_id = p.category_id
    LEFT JOIN LATERAL (
         SELECT url, alt_text FROM product_images WHERE product_id = p.product_id
          ORDER BY is_primary DESC, sort_order, created_at LIMIT 1) img ON TRUE
    LEFT JOIN product_stock s ON s.product_id = p.product_id`;

const ORDER_BY: Record<string, string> = {
  featured: `(p.attributes->>'featured') = 'true' DESC, p.created_at, p.product_name`,
  price_asc: 'p.base_price ASC, p.product_name',
  price_desc: 'p.base_price DESC, p.product_name',
  name: 'p.product_name ASC',
  newest: 'p.created_at DESC',
};

@Injectable()
export class CatalogueService {
  constructor(private readonly db: DatabaseService) {}

  async listCategories() {
    const result = await this.db.query(
      `SELECT c.category_id AS id, c.name, c.slug, c.subtitle AS sub, c.image_url AS img,
              (SELECT COUNT(*)::int FROM products p WHERE p.category_id = c.category_id AND p.is_available) AS "productCount"
         FROM categories c WHERE c.is_active ORDER BY c.sort_order, c.name`,
    );
    return result.rows.map((r) => ({ ...r, alt: r.name }));
  }

  async listProducts(q: ListProductsQuery) {
    const where: string[] = [
      'p.is_available = TRUE',
      '(c.category_id IS NULL OR c.is_active)',
    ];
    const params: unknown[] = [];

    if (q.category) {
      params.push(q.category);
      where.push(`c.slug = $${params.length}`);
    }
    if (q.q?.trim()) {
      params.push(`%${q.q.trim().replace(/[%_\\]/g, '\\$&')}%`);
      const i = params.length;
      where.push(
        `(p.product_name ILIKE $${i} OR p.description ILIKE $${i} OR p.species ILIKE $${i} OR p.attributes->>'origin' ILIKE $${i})`,
      );
    }
    if (q.inStock) where.push('COALESCE(s.stock_kg, 0) > 0');
    if (q.featured) where.push(`(p.attributes->>'featured') = 'true'`);

    const page = q.page ?? 1;
    const limit = q.limit ?? 24;
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = ORDER_BY[q.sort ?? 'featured'];

    const countResult = await this.db.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM products p LEFT JOIN categories c ON c.category_id = p.category_id LEFT JOIN product_stock s ON s.product_id = p.product_id ${whereSql}`,
      params,
    );
    const total = countResult.rows[0]?.total ?? 0;

    const rowsResult = await this.db.query(
      `${PRODUCT_SELECT} ${whereSql} ORDER BY ${orderSql} LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      params,
    );
    return {
      items: rowsResult.rows.map(toProductDto),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getProduct(idOrSlug: string) {
    const col = UUID_RE.test(idOrSlug) ? 'p.product_id' : 'p.slug';
    const result = await this.db.query(
      `${PRODUCT_SELECT} WHERE ${col} = $1 AND p.is_available = TRUE`,
      [idOrSlug],
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException('Product not found');

    const [variants, prepOptions, images] = await Promise.all([
      this.db.query(
        `SELECT variant_id AS id, variant_name AS name, sku, price_adjustment AS "priceAdjustment", weight FROM variants WHERE product_id = $1 AND is_available ORDER BY variant_name`,
        [row.id],
      ),
      this.db.query(
        `SELECT prep_option_id AS id, option_name AS name, description, preparation_fee AS fee FROM prep_options WHERE product_id = $1 AND is_available ORDER BY sort_order, option_name`,
        [row.id],
      ),
      this.db.query(
        `SELECT image_id AS id, url, alt_text AS alt, is_primary AS "isPrimary" FROM product_images WHERE product_id = $1 ORDER BY is_primary DESC, sort_order, created_at`,
        [row.id],
      ),
    ]);
    return {
      ...toProductDto(row),
      variants: variants.rows,
      prepOptions: prepOptions.rows,
      images: images.rows,
    };
  }
}
