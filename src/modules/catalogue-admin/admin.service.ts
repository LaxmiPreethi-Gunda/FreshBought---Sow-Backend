import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import { PoolClient } from 'pg';
import { AuditService } from '../../lib/audit.service.js';
import { buildUpdate, slugify, UUID_RE } from '../../lib/sql.util.js';
import { DatabaseService } from '../../database/database.service.js';
import { PRODUCT_SELECT } from '../catalogue/catalogue.service.js';
import { toProductDto } from '../catalogue/product.mapper.js';
import * as dto from './admin.dto.js';

export const UPLOAD_DIR = join(process.cwd(), 'uploads', 'products');

const PRODUCT_COLS = {
  categoryId: 'category_id',
  productName: 'product_name',
  slug: 'slug',
  sku: 'sku',
  description: 'description',
  species: 'species',
  unit: 'unit',
  weightStep: 'weight_step',
  pricingBasis: 'pricing_basis',
  basePrice: 'base_price',
  isAvailable: 'is_available',
};

@Injectable()
export class CatalogueAdminService {
  private readonly baseUrl: string;

  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.baseUrl = (
      config.get<string>('PUBLIC_BASE_URL') ?? 'http://localhost:5000'
    ).replace(/\/$/, '');
  }

  // ── Categories ──────────────────────────────────────────────────────────────

  async listCategories() {
    const r = await this.db.query(
      `SELECT category_id AS id, name, slug, subtitle, image_url AS "imageUrl",
              sort_order AS "sortOrder", is_active AS "isActive"
         FROM categories ORDER BY sort_order, name`,
    );
    return r.rows;
  }

  async createCategory(d: dto.CreateCategoryDto, actorId: string | null) {
    return this.db.withTransaction(async (client) => {
      const r = await client.query(
        `INSERT INTO categories (name, slug, subtitle, image_url, sort_order, is_active)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [
          d.name,
          d.slug ?? slugify(d.name),
          d.subtitle ?? null,
          d.imageUrl ?? null,
          d.sortOrder ?? 0,
          d.isActive ?? true,
        ],
      );
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'category.created',
          entityType: 'category',
          entityId: row.category_id,
          newValues: row,
        },
        client,
      );
      return row;
    });
  }

  async updateCategory(
    id: string,
    d: dto.UpdateCategoryDto,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      const oldR = await client.query(
        'SELECT * FROM categories WHERE category_id = $1 FOR UPDATE',
        [id],
      );
      const old = oldR.rows[0];
      if (!old) throw new NotFoundException('Category not found');
      const q = buildUpdate(
        'categories',
        'category_id',
        id,
        {
          name: 'name',
          slug: 'slug',
          subtitle: 'subtitle',
          imageUrl: 'image_url',
          sortOrder: 'sort_order',
          isActive: 'is_active',
        },
        d as Record<string, unknown>,
        ['updated_at = CURRENT_TIMESTAMP'],
      );
      if (!q) throw new BadRequestException('Nothing to update');
      const r = await client.query(q.text, q.params);
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'category.updated',
          entityType: 'category',
          entityId: id,
          oldValues: old,
          newValues: row,
        },
        client,
      );
      return row;
    });
  }

  // ── Products ─────────────────────────────────────────────────────────────────

  async listProducts(q: dto.AdminListProductsQuery) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.hidden) where.push('p.is_available = FALSE');
    if (q.category) {
      params.push(q.category);
      where.push(`c.slug = $${params.length}`);
    }
    if (q.q?.trim()) {
      params.push(`%${q.q.trim().replace(/[%_\\]/g, '\\$&')}%`);
      where.push(
        `(p.product_name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`,
      );
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const page = q.page ?? 1;
    const limit = q.limit ?? 25;
    const countR = await this.db.query(
      `SELECT COUNT(*)::int AS total FROM products p LEFT JOIN categories c ON c.category_id = p.category_id ${whereSql}`,
      params,
    );
    const total = countR.rows[0]?.total ?? 0;
    const rowsR = await this.db.query(
      `${PRODUCT_SELECT} ${whereSql} ORDER BY p.created_at DESC, p.product_name LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      params,
    );
    return {
      items: rowsR.rows.map(toProductDto),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getProduct(idOrSlug: string) {
    const col = UUID_RE.test(idOrSlug) ? 'p.product_id' : 'p.slug';
    const r = await this.db.query(`${PRODUCT_SELECT} WHERE ${col} = $1`, [
      idOrSlug,
    ]);
    const row = r.rows[0];
    if (!row) throw new NotFoundException('Product not found');
    const [variants, prepOptions, images] = await Promise.all([
      this.db.query(
        `SELECT variant_id AS id, variant_name AS "variantName", sku, price_adjustment AS "priceAdjustment", weight, is_available AS "isAvailable" FROM variants WHERE product_id = $1 ORDER BY variant_name`,
        [row.id],
      ),
      this.db.query(
        `SELECT prep_option_id AS id, option_name AS "optionName", description, preparation_fee AS "preparationFee", sort_order AS "sortOrder", is_available AS "isAvailable" FROM prep_options WHERE product_id = $1 ORDER BY sort_order, option_name`,
        [row.id],
      ),
      this.db.query(
        `SELECT image_id AS id, url, alt_text AS "altText", is_primary AS "isPrimary", sort_order AS "sortOrder" FROM product_images WHERE product_id = $1 ORDER BY is_primary DESC, sort_order, created_at`,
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

  async createProduct(d: dto.CreateProductDto, actorId: string | null) {
    this.checkKgRange(d.minKg, d.maxKg);
    const id = await this.db.withTransaction(async (client) => {
      await this.assertCategory(d.categoryId, client);
      const slug =
        d.slug ?? (await this.uniqueSlug(slugify(d.productName), client));
      const r = await client.query(
        `INSERT INTO products (category_id, product_name, slug, sku, description, species, unit, weight_step,
                               pricing_basis, base_price, attributes, is_available)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [
          d.categoryId,
          d.productName,
          slug,
          d.sku,
          d.description ?? null,
          d.species ?? null,
          d.unit,
          d.weightStep ?? null,
          d.pricingBasis,
          d.basePrice,
          this.packAttributes(d as unknown as Record<string, unknown>, {}),
          d.isAvailable ?? true,
        ],
      );
      const row = r.rows[0];
      for (const [i, p] of (d.prepOptions ?? []).entries()) {
        await client.query(
          `INSERT INTO prep_options (product_id, option_name, description, preparation_fee, sort_order, is_available) VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            row.product_id,
            p.optionName,
            p.description ?? null,
            p.preparationFee ?? 0,
            p.sortOrder ?? i,
            p.isAvailable ?? true,
          ],
        );
      }
      for (const v of d.variants ?? []) {
        await client.query(
          `INSERT INTO variants (product_id, variant_name, sku, price_adjustment, weight, is_available) VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            row.product_id,
            v.variantName,
            v.sku,
            v.priceAdjustment ?? 0,
            v.weight ?? null,
            v.isAvailable ?? true,
          ],
        );
      }
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'product.created',
          entityType: 'product',
          entityId: row.product_id,
          newValues: row,
        },
        client,
      );
      return row.product_id as string;
    });
    return this.getProduct(id);
  }

  async updateProduct(
    id: string,
    d: dto.UpdateProductDto,
    actorId: string | null,
  ) {
    this.checkKgRange(d.minKg, d.maxKg);
    await this.db.withTransaction(async (client) => {
      const oldR = await client.query(
        'SELECT * FROM products WHERE product_id = $1 FOR UPDATE',
        [id],
      );
      const old = oldR.rows[0];
      if (!old) throw new NotFoundException('Product not found');
      if (d.categoryId) await this.assertCategory(d.categoryId, client);
      const patch: Record<string, unknown> = { ...d };
      if (this.hasDisplayFields(d as Record<string, unknown>))
        patch['attributes'] = this.packAttributes(
          d as unknown as Record<string, unknown>,
          old.attributes ?? {},
        );
      const q = buildUpdate(
        'products',
        'product_id',
        id,
        { ...PRODUCT_COLS, attributes: 'attributes' },
        patch,
        ['updated_at = CURRENT_TIMESTAMP'],
      );
      if (!q) throw new BadRequestException('Nothing to update');
      const r = await client.query(q.text, q.params);
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'product.updated',
          entityType: 'product',
          entityId: id,
          oldValues: old,
          newValues: row,
        },
        client,
      );
    });
    return this.getProduct(id);
  }

  async setPrice(id: string, d: dto.SetPriceDto, actorId: string | null) {
    await this.db.withTransaction(async (client) => {
      const oldR = await client.query(
        'SELECT base_price FROM products WHERE product_id = $1 FOR UPDATE',
        [id],
      );
      const old = oldR.rows[0];
      if (!old) throw new NotFoundException('Product not found');
      await client.query(
        'UPDATE products SET base_price = $1, updated_at = CURRENT_TIMESTAMP WHERE product_id = $2',
        [d.basePrice, id],
      );
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'product.price_changed',
          entityType: 'product',
          entityId: id,
          oldValues: { basePrice: old.base_price },
          newValues: { basePrice: d.basePrice },
        },
        client,
      );
    });
    return this.getProduct(id);
  }

  async archiveProduct(id: string, actorId: string | null) {
    await this.db.withTransaction(async (client) => {
      const oldR = await client.query(
        'SELECT product_id, is_available FROM products WHERE product_id = $1 FOR UPDATE',
        [id],
      );
      const old = oldR.rows[0];
      if (!old) throw new NotFoundException('Product not found');
      await client.query(
        'UPDATE products SET is_available = FALSE, updated_at = CURRENT_TIMESTAMP WHERE product_id = $1',
        [id],
      );
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'product.archived',
          entityType: 'product',
          entityId: id,
          oldValues: { isAvailable: old.is_available },
          newValues: { isAvailable: false },
        },
        client,
      );
    });
    return { id, isAvailable: false };
  }

  // ── Variants ──────────────────────────────────────────────────────────────────

  async addVariant(
    productId: string,
    d: dto.CreateVariantDto,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      await this.assertProduct(productId, client);
      const r = await client.query(
        `INSERT INTO variants (product_id, variant_name, sku, price_adjustment, weight, is_available) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [
          productId,
          d.variantName,
          d.sku,
          d.priceAdjustment ?? 0,
          d.weight ?? null,
          d.isAvailable ?? true,
        ],
      );
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'variant.created',
          entityType: 'variant',
          entityId: row.variant_id,
          newValues: row,
        },
        client,
      );
      return row;
    });
  }

  async updateVariant(
    productId: string,
    variantId: string,
    d: dto.UpdateVariantDto,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      const oldR = await client.query(
        'SELECT * FROM variants WHERE variant_id = $1 AND product_id = $2 FOR UPDATE',
        [variantId, productId],
      );
      const old = oldR.rows[0];
      if (!old) throw new NotFoundException('Variant not found');
      const q = buildUpdate(
        'variants',
        'variant_id',
        variantId,
        {
          variantName: 'variant_name',
          sku: 'sku',
          priceAdjustment: 'price_adjustment',
          weight: 'weight',
          isAvailable: 'is_available',
        },
        d as Record<string, unknown>,
      );
      if (!q) throw new BadRequestException('Nothing to update');
      const r = await client.query(q.text, q.params);
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'variant.updated',
          entityType: 'variant',
          entityId: variantId,
          oldValues: old,
          newValues: row,
        },
        client,
      );
      return row;
    });
  }

  async deleteVariant(
    productId: string,
    variantId: string,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      let old: unknown;
      try {
        const r = await client.query(
          'DELETE FROM variants WHERE variant_id = $1 AND product_id = $2 RETURNING *',
          [variantId, productId],
        );
        old = r.rows[0];
      } catch (e: any) {
        if (e.code === '23503')
          throw new ConflictException(
            'Variant is used in carts or orders. Mark it unavailable instead.',
          );
        throw e;
      }
      if (!old) throw new NotFoundException('Variant not found');
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'variant.deleted',
          entityType: 'variant',
          entityId: variantId,
          oldValues: old,
        },
        client,
      );
      return { deleted: true };
    });
  }

  // ── Prep options ──────────────────────────────────────────────────────────────

  async addPrepOption(
    productId: string,
    d: dto.CreatePrepOptionDto,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      await this.assertProduct(productId, client);
      const r = await client.query(
        `INSERT INTO prep_options (product_id, option_name, description, preparation_fee, sort_order, is_available) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [
          productId,
          d.optionName,
          d.description ?? null,
          d.preparationFee ?? 0,
          d.sortOrder ?? 0,
          d.isAvailable ?? true,
        ],
      );
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'prep_option.created',
          entityType: 'prep_option',
          entityId: row.prep_option_id,
          newValues: row,
        },
        client,
      );
      return row;
    });
  }

  async updatePrepOption(
    productId: string,
    optionId: string,
    d: dto.UpdatePrepOptionDto,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      const oldR = await client.query(
        'SELECT * FROM prep_options WHERE prep_option_id = $1 AND product_id = $2 FOR UPDATE',
        [optionId, productId],
      );
      const old = oldR.rows[0];
      if (!old) throw new NotFoundException('Prep option not found');
      const q = buildUpdate(
        'prep_options',
        'prep_option_id',
        optionId,
        {
          optionName: 'option_name',
          description: 'description',
          preparationFee: 'preparation_fee',
          sortOrder: 'sort_order',
          isAvailable: 'is_available',
        },
        d as Record<string, unknown>,
      );
      if (!q) throw new BadRequestException('Nothing to update');
      const r = await client.query(q.text, q.params);
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'prep_option.updated',
          entityType: 'prep_option',
          entityId: optionId,
          oldValues: old,
          newValues: row,
        },
        client,
      );
      return row;
    });
  }

  async deletePrepOption(
    productId: string,
    optionId: string,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      let old: unknown;
      try {
        const r = await client.query(
          'DELETE FROM prep_options WHERE prep_option_id = $1 AND product_id = $2 RETURNING *',
          [optionId, productId],
        );
        old = r.rows[0];
      } catch (e: any) {
        if (e.code === '23503')
          throw new ConflictException(
            'Prep option is used in carts or orders. Mark it unavailable instead.',
          );
        throw e;
      }
      if (!old) throw new NotFoundException('Prep option not found');
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'prep_option.deleted',
          entityType: 'prep_option',
          entityId: optionId,
          oldValues: old,
        },
        client,
      );
      return { deleted: true };
    });
  }

  // ── Images ────────────────────────────────────────────────────────────────────

  async addImage(
    productId: string,
    file: Express.Multer.File | undefined,
    d: dto.UploadImageDto,
    actorId: string | null,
  ) {
    if (!file)
      throw new BadRequestException(
        'Send the image as multipart field "file" (jpg, png or webp, max 5 MB)',
      );
    if (!(await this.hasImageSignature(file.path))) {
      await fs.unlink(file.path).catch(() => undefined);
      throw new BadRequestException(
        'File is not a valid jpg, png or webp image',
      );
    }
    try {
      return await this.db.withTransaction(async (client) => {
        await this.assertProduct(productId, client);
        const countR = await client.query(
          'SELECT COUNT(*)::int AS n FROM product_images WHERE product_id = $1',
          [productId],
        );
        const n = countR.rows[0]?.n ?? 0;
        const makePrimary = d.isPrimary === true || n === 0;
        if (makePrimary)
          await client.query(
            'UPDATE product_images SET is_primary = FALSE WHERE product_id = $1',
            [productId],
          );
        const r = await client.query(
          `INSERT INTO product_images (product_id, url, storage_key, alt_text, is_primary, sort_order) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
          [
            productId,
            `${this.baseUrl}/uploads/products/${file.filename}`,
            file.filename,
            d.altText ?? null,
            makePrimary,
            n,
          ],
        );
        const row = r.rows[0];
        await this.audit.log(
          {
            actorUserId: actorId,
            action: 'product_image.added',
            entityType: 'product_image',
            entityId: row.image_id,
            newValues: row,
          },
          client,
        );
        return row;
      });
    } catch (e) {
      await fs.unlink(file.path).catch(() => undefined);
      throw e;
    }
  }

  async updateImage(
    productId: string,
    imageId: string,
    d: dto.UpdateImageDto,
    actorId: string | null,
  ) {
    return this.db.withTransaction(async (client) => {
      const oldR = await client.query(
        'SELECT * FROM product_images WHERE image_id = $1 AND product_id = $2 FOR UPDATE',
        [imageId, productId],
      );
      const old = oldR.rows[0];
      if (!old) throw new NotFoundException('Image not found');
      if (d.isPrimary === true)
        await client.query(
          'UPDATE product_images SET is_primary = FALSE WHERE product_id = $1',
          [productId],
        );
      else if (d.isPrimary === false && old.is_primary)
        throw new BadRequestException('Set another image as primary instead');
      const q = buildUpdate(
        'product_images',
        'image_id',
        imageId,
        {
          altText: 'alt_text',
          sortOrder: 'sort_order',
          isPrimary: 'is_primary',
        },
        d as Record<string, unknown>,
      );
      if (!q) throw new BadRequestException('Nothing to update');
      const r = await client.query(q.text, q.params);
      const row = r.rows[0];
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'product_image.updated',
          entityType: 'product_image',
          entityId: imageId,
          oldValues: old,
          newValues: row,
        },
        client,
      );
      return row;
    });
  }

  async deleteImage(
    productId: string,
    imageId: string,
    actorId: string | null,
  ) {
    const removed = await this.db.withTransaction(async (client) => {
      const r = await client.query(
        'DELETE FROM product_images WHERE image_id = $1 AND product_id = $2 RETURNING *',
        [imageId, productId],
      );
      const old = r.rows[0];
      if (!old) throw new NotFoundException('Image not found');
      if (old.is_primary) {
        await client.query(
          `UPDATE product_images SET is_primary = TRUE WHERE image_id = (SELECT image_id FROM product_images WHERE product_id = $1 ORDER BY sort_order, created_at LIMIT 1)`,
          [productId],
        );
      }
      await this.audit.log(
        {
          actorUserId: actorId,
          action: 'product_image.deleted',
          entityType: 'product_image',
          entityId: imageId,
          oldValues: old,
        },
        client,
      );
      return old;
    });
    if (removed.storage_key)
      await fs
        .unlink(join(UPLOAD_DIR, removed.storage_key))
        .catch(() => undefined);
    return { deleted: true };
  }

  // ── private helpers ───────────────────────────────────────────────────────────

  private async assertCategory(id: string, client: PoolClient) {
    const r = await client.query(
      'SELECT 1 FROM categories WHERE category_id = $1',
      [id],
    );
    if (!r.rows[0]) throw new BadRequestException('Category does not exist');
  }
  private async assertProduct(id: string, client: PoolClient) {
    const r = await client.query(
      'SELECT 1 FROM products WHERE product_id = $1',
      [id],
    );
    if (!r.rows[0]) throw new NotFoundException('Product not found');
  }
  private async uniqueSlug(base: string, client: PoolClient) {
    let slug = base || 'product';
    for (
      let i = 2;
      (await client.query('SELECT 1 FROM products WHERE slug = $1', [slug]))
        .rows[0];
      i++
    )
      slug = `${base}-${i}`;
    return slug;
  }
  private checkKgRange(min?: number, max?: number) {
    if (min !== undefined && max !== undefined && min > max)
      throw new BadRequestException('minKg cannot be greater than maxKg');
  }
  private hasDisplayFields(d: Record<string, unknown>) {
    return [
      'tag',
      'origin',
      'pricingLabel',
      'minKg',
      'maxKg',
      'featured',
      'attributes',
    ].some((k) => d[k] !== undefined);
  }
  private packAttributes(
    d: Record<string, unknown>,
    existing: Record<string, unknown>,
  ) {
    const out: Record<string, unknown> = {
      ...existing,
      ...((d.attributes as Record<string, unknown>) ?? {}),
    };
    for (const k of [
      'tag',
      'origin',
      'pricingLabel',
      'minKg',
      'maxKg',
      'featured',
    ])
      if (d[k] !== undefined) out[k] = d[k];
    return out;
  }
  private async hasImageSignature(path: string) {
    const fh = await fs.open(path, 'r');
    try {
      const buf = Buffer.alloc(12);
      await fh.read(buf, 0, 12, 0);
      const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      const png = buf
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const webp =
        buf.subarray(0, 4).toString() === 'RIFF' &&
        buf.subarray(8, 12).toString() === 'WEBP';
      return jpg || png || webp;
    } finally {
      await fh.close();
    }
  }
}

export const newImageName = (mimetype: string) =>
  `${randomUUID()}${mimetype === 'image/png' ? '.png' : mimetype === 'image/webp' ? '.webp' : '.jpg'}`;
