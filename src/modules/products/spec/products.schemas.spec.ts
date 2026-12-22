import {
  createPrepOptionSchema,
  createProductSchema,
  createVariantSchema,
  listAdminProductsQuerySchema,
  publicListProductsQuerySchema,
  updatePrepOptionSchema,
  updateProductSchema,
  updateVariantSchema,
} from '../products.schemas.js';

describe('product schemas', () => {
  it('validates and trims a new product', () => {
    const parsed = createProductSchema.parse({
      product_name: '  Atlantic Salmon  ',
      description: '  Fresh Atlantic salmon fillet.  ',
      sku: ' SAL-001 ',
      species: ' Salmon ',
      unit: ' kg ',
      weight_step: 0.5,
      pricing_basis: 'per_kg',
      base_price: 28.99,
      attributes: {
        category: ' Fresh Fish ',
        image_url: 'https://example.com/salmon.jpg',
        image_alt: 'Atlantic salmon fillet',
        origin: 'Atlantic',
        min_order_quantity: 0.5,
        max_order_quantity: 10,
      },
    });

    expect(parsed).toEqual({
      product_name: 'Atlantic Salmon',
      description: 'Fresh Atlantic salmon fillet.',
      sku: 'SAL-001',
      species: 'Salmon',
      unit: 'kg',
      weight_step: 0.5,
      pricing_basis: 'per_kg',
      base_price: 28.99,
      attributes: {
        category: 'Fresh Fish',
        image_url: 'https://example.com/salmon.jpg',
        image_alt: 'Atlantic salmon fillet',
        origin: 'Atlantic',
        min_order_quantity: 0.5,
        max_order_quantity: 10,
      },
    });
  });

  it('rejects invalid product fields and attributes', () => {
    const valid = {
      product_name: 'Atlantic Salmon',
      sku: 'SAL-001',
      unit: 'kg',
      pricing_basis: 'per_kg',
      base_price: 28.99,
      attributes: { category: 'Fresh Fish' },
    };

    expect(() =>
      createProductSchema.parse({ ...valid, priority: 'high' }),
    ).toThrow();
    expect(() =>
      createProductSchema.parse({ ...valid, pricing_basis: 'per_lb' }),
    ).toThrow();
    expect(() =>
      createProductSchema.parse({ ...valid, base_price: -1 }),
    ).toThrow();
    expect(() =>
      createProductSchema.parse({ ...valid, weight_step: 0 }),
    ).toThrow();
    expect(() =>
      createProductSchema.parse({ ...valid, attributes: {} }),
    ).toThrow();
    expect(() =>
      createProductSchema.parse({
        ...valid,
        attributes: {
          category: 'Fresh Fish',
          min_order_quantity: 5,
          max_order_quantity: 2,
        },
      }),
    ).toThrow();
    expect(() =>
      createProductSchema.parse({
        ...valid,
        attributes: {
          category: 'Fresh Fish',
          image_url: 'not-a-url',
        },
      }),
    ).toThrow();
  });

  it('requires at least one field on product updates', () => {
    expect(() => updateProductSchema.parse({})).toThrow();

    expect(
      updateProductSchema.parse({
        is_available: false,
        base_price: 31.5,
      }),
    ).toEqual({
      is_available: false,
      base_price: 31.5,
    });
  });

  it('validates variants and prep options', () => {
    expect(
      createVariantSchema.parse({
        variant_name: '  Whole  ',
        sku: ' SAL-001-W ',
        price_adjustment: -1.5,
        weight: 1.25,
      }),
    ).toEqual({
      variant_name: 'Whole',
      sku: 'SAL-001-W',
      price_adjustment: -1.5,
      weight: 1.25,
    });

    expect(() =>
      createVariantSchema.parse({
        variant_name: 'Whole',
        sku: 'SAL-001-W',
        weight: 0,
      }),
    ).toThrow();
    expect(() =>
      updateVariantSchema.parse({ variant_name: 'Whole', extra: true }),
    ).toThrow();
    expect(() => updateVariantSchema.parse({})).toThrow();

    expect(
      createPrepOptionSchema.parse({
        option_name: '  Cleaned  ',
        description: '  Cleaned and gutted.  ',
        preparation_fee: 2.5,
      }),
    ).toEqual({
      option_name: 'Cleaned',
      description: 'Cleaned and gutted.',
      preparation_fee: 2.5,
    });

    expect(() =>
      createPrepOptionSchema.parse({
        option_name: 'Cleaned',
        preparation_fee: -1,
      }),
    ).toThrow();
    expect(() => updatePrepOptionSchema.parse({})).toThrow();
  });

  it('applies defaults and coerces pagination for public lists', () => {
    expect(publicListProductsQuerySchema.parse({})).toEqual({
      sort: 'newest',
      limit: 20,
      offset: 0,
    });

    expect(
      publicListProductsQuerySchema.parse({
        q: ' salmon ',
        category: 'Fresh Fish',
        species: 'Salmon',
        pricing_basis: 'per_kg',
        sort: 'price_low',
        limit: '10',
        offset: '5',
      }),
    ).toEqual({
      q: 'salmon',
      category: 'Fresh Fish',
      species: 'Salmon',
      pricing_basis: 'per_kg',
      sort: 'price_low',
      limit: 10,
      offset: 5,
    });

    expect(() =>
      publicListProductsQuerySchema.parse({ limit: '101' }),
    ).toThrow();
    expect(() =>
      publicListProductsQuerySchema.parse({ sort: 'popular' }),
    ).toThrow();
    expect(() =>
      publicListProductsQuerySchema.parse({ unknown: 'value' }),
    ).toThrow();
  });

  it('parses admin availability filters', () => {
    expect(
      listAdminProductsQuerySchema.parse({ is_available: 'false' }),
    ).toEqual({
      is_available: false,
      sort: 'newest',
      limit: 20,
      offset: 0,
    });

    expect(
      listAdminProductsQuerySchema.parse({ is_available: 'true' }),
    ).toMatchObject({ is_available: true });

    expect(() =>
      listAdminProductsQuerySchema.parse({ is_available: 'maybe' }),
    ).toThrow();
  });
});
