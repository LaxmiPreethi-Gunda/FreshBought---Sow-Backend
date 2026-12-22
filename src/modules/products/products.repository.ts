import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../../database/database.service.js';
import type {
  CreatePrepOption,
  CreateProduct,
  CreateVariant,
  ListAdminProductsQuery,
  PrepOptionId,
  PricingBasis,
  ProductId,
  PublicListProductsQuery,
  UpdatePrepOption,
  UpdateProduct,
  UpdateVariant,
  VariantId,
} from './products.schemas.js';

interface ProductRow extends QueryResultRow {
  product_id: string;
  product_name: string;
  description: string | null;
  sku: string;
  species: string | null;
  unit: string;
  weight_step: string | null;
  pricing_basis: PricingBasis;
  base_price: string;
  attributes: unknown;
  is_available: boolean | null;
  created_at: Date | null;
  updated_at: Date | null;
  price_from: string | number | null;
  variant_count: number | null;
  prep_option_count: number | null;
}

interface VariantRow extends QueryResultRow {
  variant_id: string;
  product_id: string;
  variant_name: string;
  sku: string;
  price_adjustment: string | null;
  weight: string | null;
  is_available: boolean | null;
}

interface PrepOptionRow extends QueryResultRow {
  prep_option_id: string;
  product_id: string;
  option_name: string;
  description: string | null;
  preparation_fee: string | null;
  is_available: boolean | null;
}

interface BasePriceRow extends QueryResultRow {
  base_price: string;
}

interface MinAdjustmentRow extends QueryResultRow {
  min_adjustment: string | null;
}

export interface Product {
  product_id: string;
  product_name: string;
  description: string | null;
  sku: string;
  species: string | null;
  unit: string;
  weight_step: number | null;
  pricing_basis: PricingBasis;
  base_price: number;
  attributes: Record<string, unknown>;
  is_available: boolean;
  created_at: Date | null;
  updated_at: Date | null;
  price_from: number;
  variant_count: number;
  prep_option_count: number;
}

export interface ProductVariant {
  variant_id: string;
  product_id: string;
  variant_name: string;
  sku: string;
  price_adjustment: number;
  weight: number | null;
  is_available: boolean;
  price: number;
}

export interface PrepOption {
  prep_option_id: string;
  product_id: string;
  option_name: string;
  description: string | null;
  preparation_fee: number;
  is_available: boolean;
}

export interface ProductDetails extends Product {
  variants: ProductVariant[];
  prep_options: PrepOption[];
}

export interface ProductListResult {
  items: Product[];
  total: number;
}

export interface DeleteProductResult {
  success: true;
  product_id: string;
}

export interface DeleteVariantResult {
  success: true;
  variant_id: string;
  product_id: string;
}

export interface DeletePrepOptionResult {
  success: true;
  prep_option_id: string;
  product_id: string;
}

const variantColumns =
  'variant_id, product_id, variant_name, sku, price_adjustment, weight, is_available';

const prepOptionColumns =
  'prep_option_id, product_id, option_name, description, preparation_fee, is_available';

const editableProductFields = [
  'product_name',
  'description',
  'sku',
  'species',
  'unit',
  'weight_step',
  'pricing_basis',
  'base_price',
  'attributes',
  'is_available',
] as const;

const editableVariantFields = [
  'variant_name',
  'sku',
  'price_adjustment',
  'weight',
  'is_available',
] as const;

const editablePrepOptionFields = [
  'option_name',
  'description',
  'preparation_fee',
  'is_available',
] as const;

const productSortSql: Record<string, string> = {
  name: 'p.product_name ASC, p.product_id ASC',
  price_low: 'p.base_price ASC, p.product_name ASC, p.product_id ASC',
  price_high: 'p.base_price DESC, p.product_name ASC, p.product_id ASC',
  newest: 'p.created_at DESC NULLS LAST, p.product_id DESC',
};

function buildProductSelectColumns(onlyAvailableChildren: boolean): string {
  const variantCountFilter = onlyAvailableChildren
    ? ' AND v.is_available = TRUE'
    : '';
  const prepOptionCountFilter = onlyAvailableChildren
    ? ' AND po.is_available = TRUE'
    : '';

  return `
    p.product_id,
    p.product_name,
    p.description,
    p.sku,
    p.species,
    p.unit,
    p.weight_step,
    p.pricing_basis,
    p.base_price,
    p.attributes,
    p.is_available,
    p.created_at,
    p.updated_at,
    COALESCE(
      (
        SELECT p.base_price + MIN(v.price_adjustment)
        FROM variants v
        WHERE v.product_id = p.product_id
          AND v.is_available = TRUE
      ),
      p.base_price
    ) AS price_from,
    (
      SELECT COUNT(*)::int
      FROM variants v
      WHERE v.product_id = p.product_id${variantCountFilter}
    ) AS variant_count,
    (
      SELECT COUNT(*)::int
      FROM prep_options po
      WHERE po.product_id = p.product_id${prepOptionCountFilter}
    ) AS prep_option_count
  `;
}

function toNullableNumber(value: string | number | null): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return Number(value);
}

function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}

function normalizeAttributes(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function mapProduct(row: ProductRow): Product {
  const basePrice = Number(row.base_price);
  const priceFrom = toNullableNumber(row.price_from) ?? basePrice;

  return {
    product_id: row.product_id,
    product_name: row.product_name,
    description: row.description,
    sku: row.sku,
    species: row.species,
    unit: row.unit,
    weight_step: toNullableNumber(row.weight_step),
    pricing_basis: row.pricing_basis,
    base_price: basePrice,
    attributes: normalizeAttributes(row.attributes),
    is_available: row.is_available ?? false,
    created_at: row.created_at,
    updated_at: row.updated_at,
    price_from: priceFrom,
    variant_count: Number(row.variant_count ?? 0),
    prep_option_count: Number(row.prep_option_count ?? 0),
  };
}

function mapVariant(row: VariantRow, basePrice: number): ProductVariant {
  const priceAdjustment = Number(row.price_adjustment ?? 0);

  return {
    variant_id: row.variant_id,
    product_id: row.product_id,
    variant_name: row.variant_name,
    sku: row.sku,
    price_adjustment: priceAdjustment,
    weight: toNullableNumber(row.weight),
    is_available: row.is_available ?? false,
    price: roundMoney(basePrice + priceAdjustment),
  };
}

function mapPrepOption(row: PrepOptionRow): PrepOption {
  return {
    prep_option_id: row.prep_option_id,
    product_id: row.product_id,
    option_name: row.option_name,
    description: row.description,
    preparation_fee: Number(row.preparation_fee ?? 0),
    is_available: row.is_available ?? false,
  };
}

function hasPgCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}

function escapeLike(value: string): string {
  return value
    .replaceAll('!', '!!')
    .replaceAll('%', '!%')
    .replaceAll('_', '!_');
}

@Injectable()
export class ProductsRepository {
  constructor(private readonly db: DatabaseService) {}

  async createProduct(body: CreateProduct): Promise<Product> {
    try {
      const result = await this.db.query<ProductRow>(
        `WITH p AS (
          INSERT INTO products (
            product_name,
            description,
            sku,
            species,
            unit,
            weight_step,
            pricing_basis,
            base_price,
            attributes,
            is_available
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
          RETURNING *
        )
        SELECT ${buildProductSelectColumns(false)}
        FROM p`,
        [
          body.product_name,
          body.description ?? null,
          body.sku,
          body.species ?? null,
          body.unit,
          body.weight_step ?? null,
          body.pricing_basis,
          body.base_price,
          JSON.stringify(body.attributes),
          body.is_available ?? true,
        ],
      );
      const row = result.rows[0];
      if (!row) {
        throw new InternalServerErrorException('Failed to create product');
      }
      return mapProduct(row);
    } catch (error) {
      if (hasPgCode(error, '23505')) {
        throw new ConflictException('Product SKU already exists');
      }
      throw error;
    }
  }

  async listProducts(
    query: PublicListProductsQuery | ListAdminProductsQuery,
    publicOnly: boolean,
  ): Promise<ProductListResult> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (publicOnly) {
      conditions.push('p.is_available = TRUE');
    } else if ('is_available' in query && query.is_available !== undefined) {
      values.push(query.is_available);
      conditions.push(`p.is_available = $${values.length}`);
    }
    if (query.q) {
      values.push(`%${escapeLike(query.q)}%`);
      const pattern = `$${values.length}`;
      conditions.push(
        `(p.product_name ILIKE ${pattern} ESCAPE '!'
          OR COALESCE(p.description, '') ILIKE ${pattern} ESCAPE '!'
          OR p.sku ILIKE ${pattern} ESCAPE '!'
          OR COALESCE(p.species, '') ILIKE ${pattern} ESCAPE '!'
          OR COALESCE(p.attributes->>'category', '') ILIKE ${pattern} ESCAPE '!')`,
      );
    }
    if (query.category) {
      values.push(query.category);
      conditions.push(`p.attributes->>'category' = $${values.length}`);
    }
    if (query.species) {
      values.push(query.species);
      conditions.push(`LOWER(p.species) = LOWER($${values.length})`);
    }
    if (query.pricing_basis) {
      values.push(query.pricing_basis);
      conditions.push(`p.pricing_basis = $${values.length}`);
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = productSortSql[query.sort] ?? productSortSql.newest;

    const countResult = await this.db.query<{ total: number } & QueryResultRow>(
      `SELECT COUNT(*)::int AS total FROM products p ${where}`,
      values,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const limitParam = `$${values.length + 1}`;
    const offsetParam = `$${values.length + 2}`;
    const result = await this.db.query<ProductRow>(
      `SELECT ${buildProductSelectColumns(publicOnly)}
       FROM products p
       ${where}
       ORDER BY ${orderBy}
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      [...values, query.limit, query.offset],
    );

    return {
      items: result.rows.map(mapProduct),
      total,
    };
  }

  async getProductById(
    productId: ProductId,
    publicOnly: boolean,
  ): Promise<ProductDetails> {
    const availabilityFilter = publicOnly ? ' AND p.is_available = TRUE' : '';
    const result = await this.db.query<ProductRow>(
      `SELECT ${buildProductSelectColumns(publicOnly)}
       FROM products p
       WHERE p.product_id = $1${availabilityFilter}`,
      [productId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Product not found');
    }

    const childAvailabilityFilter = publicOnly
      ? ' AND is_available = TRUE'
      : '';
    const [variantsResult, prepOptionsResult] = await Promise.all([
      this.db.query<VariantRow>(
        `SELECT ${variantColumns}
         FROM variants
         WHERE product_id = $1${childAvailabilityFilter}
         ORDER BY variant_name ASC, variant_id ASC`,
        [productId],
      ),
      this.db.query<PrepOptionRow>(
        `SELECT ${prepOptionColumns}
         FROM prep_options
         WHERE product_id = $1${childAvailabilityFilter}
         ORDER BY option_name ASC, prep_option_id ASC`,
        [productId],
      ),
    ]);

    const product = mapProduct(row);
    return {
      ...product,
      variants: variantsResult.rows.map((variantRow) =>
        mapVariant(variantRow, product.base_price),
      ),
      prep_options: prepOptionsResult.rows.map(mapPrepOption),
    };
  }

  async updateProduct(
    productId: ProductId,
    body: UpdateProduct,
  ): Promise<Product> {
    const fields = editableProductFields.filter(
      (field) => body[field] !== undefined,
    );
    if (fields.length === 0) {
      throw new BadRequestException('At least one field is required');
    }

    if (body.base_price !== undefined) {
      const variantResult = await this.db.query<MinAdjustmentRow>(
        'SELECT MIN(price_adjustment) AS min_adjustment FROM variants WHERE product_id = $1',
        [productId],
      );
      const minAdjustment = variantResult.rows[0]?.min_adjustment;
      if (
        minAdjustment !== null &&
        minAdjustment !== undefined &&
        Number(body.base_price) + Number(minAdjustment) < 0
      ) {
        throw new BadRequestException(
          'base_price would make a variant price negative',
        );
      }
    }

    const values: unknown[] = [];
    const assignments: string[] = [];
    for (const field of fields) {
      if (field === 'attributes') {
        values.push(JSON.stringify(body.attributes));
        assignments.push(`${field} = $${values.length}::jsonb`);
      } else {
        values.push(body[field]);
        assignments.push(`${field} = $${values.length}`);
      }
    }
    assignments.push('updated_at = CURRENT_TIMESTAMP');

    values.push(productId);
    const productIdParam = `$${values.length}`;

    try {
      const result = await this.db.query<ProductRow>(
        `WITH p AS (
          UPDATE products
          SET ${assignments.join(', ')}
          WHERE product_id = ${productIdParam}
          RETURNING *
        )
        SELECT ${buildProductSelectColumns(false)}
        FROM p`,
        values,
      );
      const row = result.rows[0];
      if (!row) {
        throw new NotFoundException('Product not found');
      }
      return mapProduct(row);
    } catch (error) {
      if (hasPgCode(error, '23505')) {
        throw new ConflictException('Product SKU already exists');
      }
      throw error;
    }
  }

  async deleteProduct(productId: ProductId): Promise<DeleteProductResult> {
    try {
      const result = await this.db.query<{ product_id: string }>(
        `DELETE FROM products
         WHERE product_id = $1
         RETURNING product_id`,
        [productId],
      );
      const row = result.rows[0];
      if (!row) {
        throw new NotFoundException('Product not found');
      }
      return {
        success: true,
        product_id: row.product_id,
      };
    } catch (error) {
      if (hasPgCode(error, '23503')) {
        throw new ConflictException(
          'Product is referenced by existing records; mark it unavailable instead',
        );
      }
      throw error;
    }
  }

  async createVariant(
    productId: ProductId,
    body: CreateVariant,
  ): Promise<ProductVariant> {
    try {
      return await this.db.withTransaction(async (client) => {
        const productResult = await client.query<BasePriceRow>(
          'SELECT base_price FROM products WHERE product_id = $1 FOR UPDATE',
          [productId],
        );
        const product = productResult.rows[0];
        if (!product) {
          throw new NotFoundException('Product not found');
        }

        const basePrice = Number(product.base_price);
        const priceAdjustment = body.price_adjustment ?? 0;
        if (basePrice + priceAdjustment < 0) {
          throw new BadRequestException(
            'price_adjustment would make the variant price negative',
          );
        }

        const result = await client.query<VariantRow>(
          `INSERT INTO variants (
            product_id,
            variant_name,
            sku,
            price_adjustment,
            weight,
            is_available
          )
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING ${variantColumns}`,
          [
            productId,
            body.variant_name,
            body.sku,
            priceAdjustment,
            body.weight ?? null,
            body.is_available ?? true,
          ],
        );
        const row = result.rows[0];
        if (!row) {
          throw new InternalServerErrorException('Failed to create variant');
        }
        return mapVariant(row, basePrice);
      });
    } catch (error) {
      if (hasPgCode(error, '23505')) {
        throw new ConflictException('Variant SKU already exists');
      }
      throw error;
    }
  }

  async updateVariant(
    productId: ProductId,
    variantId: VariantId,
    body: UpdateVariant,
  ): Promise<ProductVariant> {
    const fields = editableVariantFields.filter(
      (field) => body[field] !== undefined,
    );
    if (fields.length === 0) {
      throw new BadRequestException('At least one field is required');
    }

    try {
      return await this.db.withTransaction(async (client) => {
        const productResult = await client.query<BasePriceRow>(
          'SELECT base_price FROM products WHERE product_id = $1 FOR UPDATE',
          [productId],
        );
        const product = productResult.rows[0];
        if (!product) {
          throw new NotFoundException('Product not found');
        }

        const existingResult = await client.query<VariantRow>(
          `SELECT ${variantColumns}
           FROM variants
           WHERE variant_id = $1 AND product_id = $2`,
          [variantId, productId],
        );
        const existing = existingResult.rows[0];
        if (!existing) {
          throw new NotFoundException('Variant not found');
        }

        const basePrice = Number(product.base_price);
        const nextAdjustment =
          body.price_adjustment !== undefined
            ? body.price_adjustment
            : Number(existing.price_adjustment ?? 0);
        if (basePrice + nextAdjustment < 0) {
          throw new BadRequestException(
            'price_adjustment would make the variant price negative',
          );
        }

        const values: unknown[] = [];
        const assignments: string[] = [];
        for (const field of fields) {
          values.push(body[field]);
          assignments.push(`${field} = $${values.length}`);
        }
        values.push(variantId);
        const variantIdParam = `$${values.length}`;
        values.push(productId);
        const productIdParam = `$${values.length}`;

        const result = await client.query<VariantRow>(
          `UPDATE variants
           SET ${assignments.join(', ')}
           WHERE variant_id = ${variantIdParam}
             AND product_id = ${productIdParam}
           RETURNING ${variantColumns}`,
          values,
        );
        const row = result.rows[0];
        if (!row) {
          throw new NotFoundException('Variant not found');
        }
        return mapVariant(row, basePrice);
      });
    } catch (error) {
      if (hasPgCode(error, '23505')) {
        throw new ConflictException('Variant SKU already exists');
      }
      throw error;
    }
  }

  async deleteVariant(
    productId: ProductId,
    variantId: VariantId,
  ): Promise<DeleteVariantResult> {
    try {
      const result = await this.db.query<{ variant_id: string }>(
        `DELETE FROM variants
         WHERE variant_id = $1 AND product_id = $2
         RETURNING variant_id`,
        [variantId, productId],
      );
      const row = result.rows[0];
      if (!row) {
        throw new NotFoundException('Variant not found');
      }
      return {
        success: true,
        variant_id: row.variant_id,
        product_id: productId,
      };
    } catch (error) {
      if (hasPgCode(error, '23503')) {
        throw new ConflictException(
          'Variant is referenced by existing records; mark it unavailable instead',
        );
      }
      throw error;
    }
  }

  async createPrepOption(
    productId: ProductId,
    body: CreatePrepOption,
  ): Promise<PrepOption> {
    const result = await this.db.query<PrepOptionRow>(
      `INSERT INTO prep_options (
        product_id,
        option_name,
        description,
        preparation_fee,
        is_available
      )
      SELECT $1, $2, $3, $4, $5
      WHERE EXISTS (
        SELECT 1 FROM products WHERE product_id = $1
      )
      RETURNING ${prepOptionColumns}`,
      [
        productId,
        body.option_name,
        body.description ?? null,
        body.preparation_fee ?? 0,
        body.is_available ?? true,
      ],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Product not found');
    }
    return mapPrepOption(row);
  }

  async updatePrepOption(
    productId: ProductId,
    prepOptionId: PrepOptionId,
    body: UpdatePrepOption,
  ): Promise<PrepOption> {
    const fields = editablePrepOptionFields.filter(
      (field) => body[field] !== undefined,
    );
    if (fields.length === 0) {
      throw new BadRequestException('At least one field is required');
    }

    const values: unknown[] = [];
    const assignments: string[] = [];
    for (const field of fields) {
      values.push(body[field]);
      assignments.push(`${field} = $${values.length}`);
    }
    values.push(prepOptionId);
    const prepOptionIdParam = `$${values.length}`;
    values.push(productId);
    const productIdParam = `$${values.length}`;

    const result = await this.db.query<PrepOptionRow>(
      `UPDATE prep_options
       SET ${assignments.join(', ')}
       WHERE prep_option_id = ${prepOptionIdParam}
         AND product_id = ${productIdParam}
       RETURNING ${prepOptionColumns}`,
      values,
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Prep option not found');
    }
    return mapPrepOption(row);
  }

  async deletePrepOption(
    productId: ProductId,
    prepOptionId: PrepOptionId,
  ): Promise<DeletePrepOptionResult> {
    try {
      const result = await this.db.query<{ prep_option_id: string }>(
        `DELETE FROM prep_options
         WHERE prep_option_id = $1 AND product_id = $2
         RETURNING prep_option_id`,
        [prepOptionId, productId],
      );
      const row = result.rows[0];
      if (!row) {
        throw new NotFoundException('Prep option not found');
      }
      return {
        success: true,
        prep_option_id: row.prep_option_id,
        product_id: productId,
      };
    } catch (error) {
      if (hasPgCode(error, '23503')) {
        throw new ConflictException(
          'Prep option is referenced by existing records; mark it unavailable instead',
        );
      }
      throw error;
    }
  }

  async getCategories(): Promise<string[]> {
    const result = await this.db.query<{ category: string } & QueryResultRow>(
      `SELECT DISTINCT attributes->>'category' AS category
       FROM products
       WHERE is_available = TRUE
         AND attributes ? 'category'
         AND NULLIF(BTRIM(attributes->>'category'), '') IS NOT NULL
       ORDER BY category ASC`,
    );
    return result.rows.map((row) => row.category);
  }
}
