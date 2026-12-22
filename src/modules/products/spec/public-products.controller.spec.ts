import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { PublicProductsController } from '../public-products.controller.js';
import { ProductsService } from '../products.service.js';

describe('PublicProductsController', () => {
  let controller: PublicProductsController;
  const productsService = {
    listPublicProducts: vi.fn(),
    getPublicProductById: vi.fn(),
    getPublicCategories: vi.fn(),
  };
  const productId = 'c0a80123-4567-4890-abcd-ef0123456789';

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PublicProductsController],
      providers: [{ provide: ProductsService, useValue: productsService }],
    }).compile();

    controller = module.get<PublicProductsController>(PublicProductsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates public catalog requests', async () => {
    const query = {
      sort: 'price_low' as const,
      limit: 20,
      offset: 0,
    };

    await controller.listProducts(query);
    await controller.getCategories();
    await controller.getProductById(productId);

    expect(productsService.listPublicProducts).toHaveBeenCalledWith(query);
    expect(productsService.getPublicCategories).toHaveBeenCalledWith();
    expect(productsService.getPublicProductById).toHaveBeenCalledWith(
      productId,
    );
  });
});
