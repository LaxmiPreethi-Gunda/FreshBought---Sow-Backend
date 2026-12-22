import { Controller, Get, Param, Query } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import {
  productIdSchema,
  publicListProductsQuerySchema,
  type ProductId,
  type PublicListProductsQuery,
} from './products.schemas.js';
import { ProductsService } from './products.service.js';

@Controller('public/products')
@AllowAnonymous()
export class PublicProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  listProducts(
    @Query({ schema: publicListProductsQuerySchema })
    query: PublicListProductsQuery,
  ) {
    return this.productsService.listPublicProducts(query);
  }

  @Get('categories')
  getCategories() {
    return this.productsService.getPublicCategories();
  }

  @Get(':id')
  getProductById(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
  ) {
    return this.productsService.getPublicProductById(productId);
  }
}
