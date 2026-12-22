import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import {
  createPrepOptionSchema,
  createProductSchema,
  createVariantSchema,
  listAdminProductsQuerySchema,
  prepOptionIdSchema,
  productIdSchema,
  updatePrepOptionSchema,
  updateProductSchema,
  updateVariantSchema,
  variantIdSchema,
  type CreatePrepOption,
  type CreateProduct,
  type CreateVariant,
  type ListAdminProductsQuery,
  type PrepOptionId,
  type ProductId,
  type UpdatePrepOption,
  type UpdateProduct,
  type UpdateVariant,
  type VariantId,
} from './products.schemas.js';
import { ProductsService } from './products.service.js';

@UseGuards(RbacGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @RequirePermissions('products:create')
  createProduct(@Body({ schema: createProductSchema }) body: CreateProduct) {
    return this.productsService.createProduct(body);
  }

  @Get()
  @RequirePermissions('products:read')
  listProducts(
    @Query({ schema: listAdminProductsQuerySchema })
    query: ListAdminProductsQuery,
  ) {
    return this.productsService.listProducts(query);
  }

  @Get(':id')
  @RequirePermissions('products:read')
  getProductById(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
  ) {
    return this.productsService.getProductById(productId);
  }

  @Patch(':id')
  @RequirePermissions('products:update')
  updateProduct(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
    @Body({ schema: updateProductSchema }) body: UpdateProduct,
  ) {
    return this.productsService.updateProduct(productId, body);
  }

  @Delete(':id')
  @RequirePermissions('products:delete')
  deleteProduct(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
  ) {
    return this.productsService.deleteProduct(productId);
  }

  @Post(':id/variants')
  @RequirePermissions('products:create')
  createVariant(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
    @Body({ schema: createVariantSchema }) body: CreateVariant,
  ) {
    return this.productsService.createVariant(productId, body);
  }

  @Patch(':id/variants/:variantId')
  @RequirePermissions('products:update')
  updateVariant(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
    @Param('variantId', { schema: variantIdSchema }) variantId: VariantId,
    @Body({ schema: updateVariantSchema }) body: UpdateVariant,
  ) {
    return this.productsService.updateVariant(productId, variantId, body);
  }

  @Delete(':id/variants/:variantId')
  @RequirePermissions('products:update')
  deleteVariant(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
    @Param('variantId', { schema: variantIdSchema }) variantId: VariantId,
  ) {
    return this.productsService.deleteVariant(productId, variantId);
  }

  @Post(':id/prep-options')
  @RequirePermissions('products:create')
  createPrepOption(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
    @Body({ schema: createPrepOptionSchema }) body: CreatePrepOption,
  ) {
    return this.productsService.createPrepOption(productId, body);
  }

  @Patch(':id/prep-options/:prepOptionId')
  @RequirePermissions('products:update')
  updatePrepOption(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
    @Param('prepOptionId', { schema: prepOptionIdSchema })
    prepOptionId: PrepOptionId,
    @Body({ schema: updatePrepOptionSchema }) body: UpdatePrepOption,
  ) {
    return this.productsService.updatePrepOption(productId, prepOptionId, body);
  }

  @Delete(':id/prep-options/:prepOptionId')
  @RequirePermissions('products:update')
  deletePrepOption(
    @Param('id', { schema: productIdSchema }) productId: ProductId,
    @Param('prepOptionId', { schema: prepOptionIdSchema })
    prepOptionId: PrepOptionId,
  ) {
    return this.productsService.deletePrepOption(productId, prepOptionId);
  }
}
