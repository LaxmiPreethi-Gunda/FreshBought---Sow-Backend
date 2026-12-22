import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { ProductsRepository } from '../products.repository.js';
import { ProductsService } from '../products.service.js';

describe('ProductsService', () => {
  let service: ProductsService;

  const productsRepository = {
    createProduct: vi.fn(),
    listProducts: vi.fn(),
    getProductById: vi.fn(),
    updateProduct: vi.fn(),
    deleteProduct: vi.fn(),
    createVariant: vi.fn(),
    updateVariant: vi.fn(),
    deleteVariant: vi.fn(),
    createPrepOption: vi.fn(),
    updatePrepOption: vi.fn(),
    deletePrepOption: vi.fn(),
    getCategories: vi.fn(),
  };

  const productId = 'c0a80123-4567-4890-abcd-ef0123456789';
  const variantId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';
  const prepOptionId = '7b0ef8d8-9946-4f82-a89d-d40d19c3a232';

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: ProductsRepository, useValue: productsRepository },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
  });

  it('returns pagination metadata for admin product lists', async () => {
    productsRepository.listProducts.mockResolvedValue({
      items: [{ product_id: productId }],
      total: 1,
    });
    const query = {
      sort: 'newest' as const,
      limit: 20,
      offset: 0,
      is_available: true,
    };

    await expect(service.listProducts(query)).resolves.toEqual({
      items: [{ product_id: productId }],
      total: 1,
      limit: 20,
      offset: 0,
    });
    expect(productsRepository.listProducts).toHaveBeenCalledWith(query, false);
  });

  it('returns pagination metadata and categories for public catalog requests', async () => {
    productsRepository.listProducts.mockResolvedValue({
      items: [{ product_id: productId }],
      total: 1,
    });
    productsRepository.getCategories.mockResolvedValue([
      'Fresh Fish',
      'Shellfish',
    ]);
    const query = { sort: 'price_low' as const, limit: 12, offset: 0 };

    await expect(service.listPublicProducts(query)).resolves.toEqual({
      items: [{ product_id: productId }],
      total: 1,
      limit: 12,
      offset: 0,
    });
    expect(productsRepository.listProducts).toHaveBeenCalledWith(query, true);

    await expect(service.getPublicCategories()).resolves.toEqual({
      categories: ['Fresh Fish', 'Shellfish'],
    });
  });

  it('scopes public product detail to available products', async () => {
    productsRepository.getProductById.mockResolvedValue({
      product_id: productId,
    });

    await service.getPublicProductById(productId);

    expect(productsRepository.getProductById).toHaveBeenCalledWith(
      productId,
      true,
    );
  });

  it('delegates admin product CRUD and child resource operations', async () => {
    const createBody = {
      product_name: 'Atlantic Salmon',
      sku: 'SAL-001',
      unit: 'kg',
      pricing_basis: 'per_kg' as const,
      base_price: 28.99,
      attributes: { category: 'Fresh Fish' },
    };
    const variantBody = { variant_name: 'Whole', sku: 'SAL-001-W' };
    const prepBody = { option_name: 'Cleaned' };

    await service.createProduct(createBody);
    await service.getProductById(productId);
    await service.updateProduct(productId, { is_available: false });
    await service.deleteProduct(productId);
    await service.createVariant(productId, variantBody);
    await service.updateVariant(productId, variantId, {
      price_adjustment: -1,
    });
    await service.deleteVariant(productId, variantId);
    await service.createPrepOption(productId, prepBody);
    await service.updatePrepOption(productId, prepOptionId, {
      preparation_fee: 2.5,
    });
    await service.deletePrepOption(productId, prepOptionId);

    expect(productsRepository.createProduct).toHaveBeenCalledWith(createBody);
    expect(productsRepository.getProductById).toHaveBeenCalledWith(
      productId,
      false,
    );
    expect(productsRepository.updateProduct).toHaveBeenCalledWith(productId, {
      is_available: false,
    });
    expect(productsRepository.deleteProduct).toHaveBeenCalledWith(productId);
    expect(productsRepository.createVariant).toHaveBeenCalledWith(
      productId,
      variantBody,
    );
    expect(productsRepository.updateVariant).toHaveBeenCalledWith(
      productId,
      variantId,
      { price_adjustment: -1 },
    );
    expect(productsRepository.deleteVariant).toHaveBeenCalledWith(
      productId,
      variantId,
    );
    expect(productsRepository.createPrepOption).toHaveBeenCalledWith(
      productId,
      prepBody,
    );
    expect(productsRepository.updatePrepOption).toHaveBeenCalledWith(
      productId,
      prepOptionId,
      { preparation_fee: 2.5 },
    );
    expect(productsRepository.deletePrepOption).toHaveBeenCalledWith(
      productId,
      prepOptionId,
    );
  });
});
