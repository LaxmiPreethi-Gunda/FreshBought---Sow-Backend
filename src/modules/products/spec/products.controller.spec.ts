import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { RbacService } from '../../rbac/rbac.service.js';
import { ProductsController } from '../products.controller.js';
import { ProductsService } from '../products.service.js';

describe('ProductsController', () => {
  let controller: ProductsController;
  const productsService = {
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
  };
  const productId = 'c0a80123-4567-4890-abcd-ef0123456789';
  const variantId = '690ef8d8-9946-4f82-a89d-d40d19c3a231';
  const prepOptionId = '7b0ef8d8-9946-4f82-a89d-d40d19c3a232';

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        { provide: ProductsService, useValue: productsService },
        { provide: RbacService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ProductsController>(ProductsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates product CRUD operations', async () => {
    const createBody = {
      product_name: 'Atlantic Salmon',
      sku: 'SAL-001',
      unit: 'kg',
      pricing_basis: 'per_kg' as const,
      base_price: 28.99,
      attributes: { category: 'Fresh Fish' },
    };
    const query = {
      sort: 'newest' as const,
      limit: 20,
      offset: 0,
    };

    await controller.createProduct(createBody);
    await controller.listProducts(query);
    await controller.getProductById(productId);
    await controller.updateProduct(productId, { is_available: false });
    await controller.deleteProduct(productId);

    expect(productsService.createProduct).toHaveBeenCalledWith(createBody);
    expect(productsService.listProducts).toHaveBeenCalledWith(query);
    expect(productsService.getProductById).toHaveBeenCalledWith(productId);
    expect(productsService.updateProduct).toHaveBeenCalledWith(productId, {
      is_available: false,
    });
    expect(productsService.deleteProduct).toHaveBeenCalledWith(productId);
  });

  it('delegates variant and prep option operations', async () => {
    const variantBody = { variant_name: 'Whole', sku: 'SAL-001-W' };
    const prepBody = { option_name: 'Cleaned' };

    await controller.createVariant(productId, variantBody);
    await controller.updateVariant(productId, variantId, {
      price_adjustment: -1,
    });
    await controller.deleteVariant(productId, variantId);
    await controller.createPrepOption(productId, prepBody);
    await controller.updatePrepOption(productId, prepOptionId, {
      preparation_fee: 2.5,
    });
    await controller.deletePrepOption(productId, prepOptionId);

    expect(productsService.createVariant).toHaveBeenCalledWith(
      productId,
      variantBody,
    );
    expect(productsService.updateVariant).toHaveBeenCalledWith(
      productId,
      variantId,
      { price_adjustment: -1 },
    );
    expect(productsService.deleteVariant).toHaveBeenCalledWith(
      productId,
      variantId,
    );
    expect(productsService.createPrepOption).toHaveBeenCalledWith(
      productId,
      prepBody,
    );
    expect(productsService.updatePrepOption).toHaveBeenCalledWith(
      productId,
      prepOptionId,
      { preparation_fee: 2.5 },
    );
    expect(productsService.deletePrepOption).toHaveBeenCalledWith(
      productId,
      prepOptionId,
    );
  });
});
