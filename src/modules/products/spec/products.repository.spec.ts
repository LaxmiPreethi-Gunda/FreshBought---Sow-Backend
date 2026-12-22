import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { vi } from 'vitest';
import { DatabaseService } from '../../../database/database.service.js';
import { ProductsRepository } from '../products.repository.js';

describe('ProductsRepository', () => {
  const query = vi.fn();
  const clientQuery = vi.fn();
  const client = { query: clientQuery };
  const withTransaction = vi.fn(
    async <T>(callback: (client: typeof client) => Promise<T>) =>
      callback(client),
  );
  const repository = new ProductsRepository({
    query,
    withTransaction,
  } as unknown as DatabaseService);

  const productId = 'c0a80123-4567-4890-abcd-ef0123456789';
  const variantId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';
  const prepOptionId = '7b0ef8d8-9946-4f82-a89d-d40d19c3a232';
  const now = new Date('2026-01-01T00:00:00.000Z');

  const attributes = {
    category: 'Fresh Fish',
    image_url: 'https://example.com/salmon.jpg',
    origin: 'Atlantic',
  };

  const productRow = {
    product_id: productId,
    product_name: 'Atlantic Salmon',
    description: 'Fresh Atlantic salmon fillet.',
    sku: 'SAL-001',
    species: 'Salmon',
    unit: 'kg',
    weight_step: '0.500',
    pricing_basis: 'per_kg',
    base_price: '28.99',
    attributes,
    is_available: true,
    created_at: now,
    updated_at: now,
    price_from: '27.99',
    variant_count: 1,
    prep_option_count: 1,
  };

  const variantRow = {
    variant_id: variantId,
    product_id: productId,
    variant_name: 'Whole',
    sku: 'SAL-001-W',
    price_adjustment: '-1.00',
    weight: '1.000',
    is_available: true,
  };

  const prepOptionRow = {
    prep_option_id: prepOptionId,
    product_id: productId,
    option_name: 'Cleaned',
    description: 'Cleaned and gutted.',
    preparation_fee: '2.50',
    is_available: true,
  };

  const createProductBody = {
    product_name: 'Atlantic Salmon',
    sku: 'SAL-001',
    unit: 'kg',
    pricing_basis: 'per_kg' as const,
    base_price: 28.99,
    attributes,
  };

  beforeEach(() => {
    query.mockReset();
    clientQuery.mockReset();
    withTransaction.mockClear();
  });

  it('creates a product with normalized defaults and mapped numeric fields', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          ...productRow,
          price_from: '28.99',
          variant_count: 0,
          prep_option_count: 0,
        },
      ],
    });

    await expect(repository.createProduct(createProductBody)).resolves.toEqual(
      expect.objectContaining({
        product_id: productId,
        base_price: 28.99,
        weight_step: 0.5,
        price_from: 28.99,
        is_available: true,
        attributes,
        variant_count: 0,
        prep_option_count: 0,
      }),
    );

    const call = query.mock.calls[0]!;
    expect(call[0]).toContain('INSERT INTO products');
    expect(call[1]).toEqual([
      'Atlantic Salmon',
      null,
      'SAL-001',
      null,
      'kg',
      null,
      'per_kg',
      28.99,
      JSON.stringify(attributes),
      true,
    ]);
  });

  it('maps duplicate product SKUs to a conflict', async () => {
    query.mockRejectedValueOnce({ code: '23505' });

    await expect(
      repository.createProduct(createProductBody),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('scopes public lists to available products and applies filters and sorting', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({ rows: [productRow] });

    await expect(
      repository.listProducts(
        {
          q: '100%_off',
          category: 'Fresh Fish',
          species: 'Salmon',
          pricing_basis: 'per_kg',
          sort: 'price_low',
          limit: 10,
          offset: 5,
        },
        true,
      ),
    ).resolves.toEqual({
      items: [expect.objectContaining({ product_id: productId })],
      total: 1,
    });

    const countCall = query.mock.calls[0]!;
    expect(countCall[0]).toContain('p.is_available = TRUE');
    expect(countCall[0]).toContain('p.product_name ILIKE $1 ESCAPE');
    expect(countCall[0]).toContain("p.attributes->>'category' = $2");
    expect(countCall[0]).toContain('LOWER(p.species) = LOWER($3)');
    expect(countCall[0]).toContain('p.pricing_basis = $4');
    expect(countCall[1]).toEqual([
      '%100!%!_off%',
      'Fresh Fish',
      'Salmon',
      'per_kg',
    ]);

    const listCall = query.mock.calls[1]!;
    expect(listCall[0]).toContain('ORDER BY p.base_price ASC');
    expect(listCall[0]).toContain('LIMIT $5 OFFSET $6');
    expect(listCall[1]).toEqual([
      '%100!%!_off%',
      'Fresh Fish',
      'Salmon',
      'per_kg',
      10,
      5,
    ]);
  });

  it('lets admin lists include unavailable products with availability filtering', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });

    await repository.listProducts(
      {
        is_available: false,
        sort: 'newest',
        limit: 20,
        offset: 0,
      },
      false,
    );

    const countCall = query.mock.calls[0]!;
    expect(countCall[0]).toContain('p.is_available = $1');
    expect(countCall[0]).not.toContain('p.is_available = TRUE');
    expect(countCall[1]).toEqual([false]);
    expect(query.mock.calls[1]![0]).toContain(
      'ORDER BY p.created_at DESC NULLS LAST',
    );
    expect(query.mock.calls[1]![1]).toEqual([false, 20, 0]);
  });

  it('returns public product detail with available variants and prep options', async () => {
    query
      .mockResolvedValueOnce({ rows: [productRow] })
      .mockResolvedValueOnce({ rows: [variantRow] })
      .mockResolvedValueOnce({ rows: [prepOptionRow] });

    await expect(
      repository.getProductById(productId, true),
    ).resolves.toMatchObject({
      product_id: productId,
      base_price: 28.99,
      price_from: 27.99,
      variants: [
        expect.objectContaining({
          variant_id: variantId,
          price_adjustment: -1,
          weight: 1,
          price: 27.99,
        }),
      ],
      prep_options: [
        expect.objectContaining({
          prep_option_id: prepOptionId,
          preparation_fee: 2.5,
        }),
      ],
    });

    const productCall = query.mock.calls[0]!;
    expect(productCall[0]).toContain(
      'WHERE p.product_id = $1 AND p.is_available = TRUE',
    );
    expect(productCall[1]).toEqual([productId]);
    expect(query.mock.calls[1]![0]).toContain('AND is_available = TRUE');
    expect(query.mock.calls[2]![0]).toContain('AND is_available = TRUE');
    expect(query.mock.calls[1]![1]).toEqual([productId]);
    expect(query.mock.calls[2]![1]).toEqual([productId]);
  });

  it('returns all children for admin detail and hides missing products', async () => {
    query
      .mockResolvedValueOnce({
        rows: [{ ...productRow, price_from: '28.99' }],
      })
      .mockResolvedValueOnce({
        rows: [{ ...variantRow, is_available: false }],
      })
      .mockResolvedValueOnce({ rows: [prepOptionRow] });

    const detail = await repository.getProductById(productId, false);
    expect(detail.variants[0]).toMatchObject({
      variant_id: variantId,
      is_available: false,
    });
    expect(query.mock.calls[0]![0]).not.toContain(
      'WHERE p.product_id = $1 AND p.is_available = TRUE',
    );
    expect(query.mock.calls[1]![0]).not.toContain('AND is_available = TRUE');
    expect(query.mock.calls[2]![0]).not.toContain('AND is_available = TRUE');

    query.mockReset();
    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.getProductById(productId, false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires at least one field when updating a product', async () => {
    await expect(
      repository.updateProduct(productId, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects a base price that would make an existing variant negative', async () => {
    query.mockResolvedValueOnce({ rows: [{ min_adjustment: '-5.00' }] });

    await expect(
      repository.updateProduct(productId, { base_price: 4.99 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]![0]).toContain('MIN(price_adjustment)');
    expect(query.mock.calls[0]![1]).toEqual([productId]);
  });

  it('updates product fields and maps SKU conflicts and missing rows', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          ...productRow,
          product_name: 'Updated Salmon',
          description: null,
        },
      ],
    });

    await expect(
      repository.updateProduct(productId, {
        product_name: 'Updated Salmon',
        description: null,
        attributes: { category: 'Fresh Fish' },
      }),
    ).resolves.toMatchObject({
      product_name: 'Updated Salmon',
      description: null,
    });

    const updateCall = query.mock.calls[0]!;
    expect(updateCall[0]).toContain('product_name = $1');
    expect(updateCall[0]).toContain('description = $2');
    expect(updateCall[0]).toContain('attributes = $3::jsonb');
    expect(updateCall[0]).toContain('updated_at = CURRENT_TIMESTAMP');
    expect(updateCall[0]).toContain('WHERE product_id = $4');
    expect(updateCall[1]).toEqual([
      'Updated Salmon',
      null,
      JSON.stringify({ category: 'Fresh Fish' }),
      productId,
    ]);

    query.mockReset();
    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.updateProduct(productId, { is_available: false }),
    ).rejects.toBeInstanceOf(NotFoundException);

    query.mockReset();
    query.mockRejectedValueOnce({ code: '23505' });
    await expect(
      repository.updateProduct(productId, { sku: 'SAL-002' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('deletes a product or reports missing and referenced products', async () => {
    query.mockResolvedValueOnce({ rows: [{ product_id: productId }] });
    await expect(repository.deleteProduct(productId)).resolves.toEqual({
      success: true,
      product_id: productId,
    });

    query.mockResolvedValueOnce({ rows: [] });
    await expect(repository.deleteProduct(productId)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    query.mockRejectedValueOnce({ code: '23503' });
    await expect(repository.deleteProduct(productId)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('creates variants with effective price checks and SKU conflict handling', async () => {
    clientQuery
      .mockResolvedValueOnce({ rows: [{ base_price: '28.99' }] })
      .mockResolvedValueOnce({ rows: [variantRow] });

    await expect(
      repository.createVariant(productId, {
        variant_name: 'Whole',
        sku: 'SAL-001-W',
        price_adjustment: -1,
      }),
    ).resolves.toMatchObject({
      variant_id: variantId,
      price_adjustment: -1,
      price: 27.99,
      weight: 1,
      is_available: true,
    });

    expect(clientQuery.mock.calls[0]![0]).toContain('FOR UPDATE');
    expect(clientQuery.mock.calls[1]![0]).toContain('INSERT INTO variants');
    expect(clientQuery.mock.calls[1]![1]).toEqual([
      productId,
      'Whole',
      'SAL-001-W',
      -1,
      null,
      true,
    ]);

    clientQuery.mockReset();
    clientQuery.mockResolvedValueOnce({ rows: [{ base_price: '10.00' }] });
    await expect(
      repository.createVariant(productId, {
        variant_name: 'Whole',
        sku: 'SAL-001-W',
        price_adjustment: -11,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(clientQuery).toHaveBeenCalledTimes(1);

    clientQuery.mockReset();
    clientQuery.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.createVariant(productId, {
        variant_name: 'Whole',
        sku: 'SAL-001-W',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    clientQuery.mockReset();
    clientQuery
      .mockResolvedValueOnce({ rows: [{ base_price: '28.99' }] })
      .mockRejectedValueOnce({ code: '23505' });
    await expect(
      repository.createVariant(productId, {
        variant_name: 'Whole',
        sku: 'SAL-001-W',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('updates variants within their parent product and validates effective price', async () => {
    await expect(
      repository.updateVariant(productId, variantId, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(withTransaction).not.toHaveBeenCalled();

    clientQuery
      .mockResolvedValueOnce({ rows: [{ base_price: '28.99' }] })
      .mockResolvedValueOnce({ rows: [variantRow] })
      .mockResolvedValueOnce({
        rows: [
          {
            ...variantRow,
            variant_name: 'Fillet',
            price_adjustment: '-2.00',
            weight: '0.500',
          },
        ],
      });

    await expect(
      repository.updateVariant(productId, variantId, {
        variant_name: 'Fillet',
        price_adjustment: -2,
        weight: 0.5,
      }),
    ).resolves.toMatchObject({
      variant_name: 'Fillet',
      price_adjustment: -2,
      weight: 0.5,
      price: 26.99,
    });

    expect(clientQuery.mock.calls[1]![0]).toContain(
      'WHERE variant_id = $1 AND product_id = $2',
    );
    expect(clientQuery.mock.calls[2]![0]).toContain('WHERE variant_id = $4');
    expect(clientQuery.mock.calls[2]![0]).toContain('AND product_id = $5');
    expect(clientQuery.mock.calls[2]![1]).toEqual([
      'Fillet',
      -2,
      0.5,
      variantId,
      productId,
    ]);

    clientQuery.mockReset();
    clientQuery
      .mockResolvedValueOnce({ rows: [{ base_price: '10.00' }] })
      .mockResolvedValueOnce({ rows: [variantRow] });
    await expect(
      repository.updateVariant(productId, variantId, {
        price_adjustment: -11,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(clientQuery).toHaveBeenCalledTimes(2);

    clientQuery.mockReset();
    clientQuery
      .mockResolvedValueOnce({ rows: [{ base_price: '28.99' }] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.updateVariant(productId, variantId, { variant_name: 'New' }),
    ).rejects.toBeInstanceOf(NotFoundException);

    clientQuery.mockReset();
    clientQuery
      .mockResolvedValueOnce({ rows: [{ base_price: '28.99' }] })
      .mockResolvedValueOnce({ rows: [variantRow] })
      .mockRejectedValueOnce({ code: '23505' });
    await expect(
      repository.updateVariant(productId, variantId, { sku: 'SAL-001-X' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('deletes variants with parent scoping and conflict handling', async () => {
    query.mockResolvedValueOnce({ rows: [{ variant_id: variantId }] });
    await expect(
      repository.deleteVariant(productId, variantId),
    ).resolves.toEqual({
      success: true,
      variant_id: variantId,
      product_id: productId,
    });
    expect(query.mock.calls[0]![0]).toContain(
      'WHERE variant_id = $1 AND product_id = $2',
    );

    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.deleteVariant(productId, variantId),
    ).rejects.toBeInstanceOf(NotFoundException);

    query.mockRejectedValueOnce({ code: '23503' });
    await expect(
      repository.deleteVariant(productId, variantId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('creates prep options for an existing product', async () => {
    query.mockResolvedValueOnce({ rows: [prepOptionRow] });

    await expect(
      repository.createPrepOption(productId, { option_name: 'Cleaned' }),
    ).resolves.toMatchObject({
      prep_option_id: prepOptionId,
      option_name: 'Cleaned',
      preparation_fee: 2.5,
      is_available: true,
    });

    expect(query.mock.calls[0]![0]).toContain('WHERE EXISTS');
    expect(query.mock.calls[0]![1]).toEqual([
      productId,
      'Cleaned',
      null,
      0,
      true,
    ]);

    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.createPrepOption(productId, { option_name: 'Cleaned' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('updates prep options with parent scoping', async () => {
    await expect(
      repository.updatePrepOption(productId, prepOptionId, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();

    query.mockResolvedValueOnce({
      rows: [{ ...prepOptionRow, description: null, preparation_fee: '3.00' }],
    });

    await expect(
      repository.updatePrepOption(productId, prepOptionId, {
        description: null,
        preparation_fee: 3,
      }),
    ).resolves.toMatchObject({
      description: null,
      preparation_fee: 3,
    });

    expect(query.mock.calls[0]![0]).toContain('WHERE prep_option_id = $3');
    expect(query.mock.calls[0]![0]).toContain('AND product_id = $4');
    expect(query.mock.calls[0]![1]).toEqual([null, 3, prepOptionId, productId]);

    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.updatePrepOption(productId, prepOptionId, {
        is_available: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deletes prep options with parent scoping and conflict handling', async () => {
    query.mockResolvedValueOnce({ rows: [{ prep_option_id: prepOptionId }] });
    await expect(
      repository.deletePrepOption(productId, prepOptionId),
    ).resolves.toEqual({
      success: true,
      prep_option_id: prepOptionId,
      product_id: productId,
    });
    expect(query.mock.calls[0]![0]).toContain(
      'WHERE prep_option_id = $1 AND product_id = $2',
    );

    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      repository.deletePrepOption(productId, prepOptionId),
    ).rejects.toBeInstanceOf(NotFoundException);

    query.mockRejectedValueOnce({ code: '23503' });
    await expect(
      repository.deletePrepOption(productId, prepOptionId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('lists distinct categories from available products', async () => {
    query.mockResolvedValueOnce({
      rows: [{ category: 'Fresh Fish' }, { category: 'Shellfish' }],
    });

    await expect(repository.getCategories()).resolves.toEqual([
      'Fresh Fish',
      'Shellfish',
    ]);

    const call = query.mock.calls[0]!;
    expect(call[0]).toContain('SELECT DISTINCT');
    expect(call[0]).toContain('WHERE is_available = TRUE');
    expect(call[0]).toContain('ORDER BY category ASC');
  });
});
