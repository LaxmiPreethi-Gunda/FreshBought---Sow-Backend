import { Injectable } from '@nestjs/common';
import { ProductsRepository } from './products.repository.js';
import type {
  CreatePrepOption,
  CreateProduct,
  CreateVariant,
  ListAdminProductsQuery,
  PrepOptionId,
  ProductId,
  PublicListProductsQuery,
  UpdatePrepOption,
  UpdateProduct,
  UpdateVariant,
  VariantId,
} from './products.schemas.js';

@Injectable()
export class ProductsService {
  constructor(private readonly productsRepository: ProductsRepository) {}

  createProduct(body: CreateProduct) {
    return this.productsRepository.createProduct(body);
  }

  async listProducts(query: ListAdminProductsQuery) {
    const result = await this.productsRepository.listProducts(query, false);
    return {
      items: result.items,
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  getProductById(productId: ProductId) {
    return this.productsRepository.getProductById(productId, false);
  }

  updateProduct(productId: ProductId, body: UpdateProduct) {
    return this.productsRepository.updateProduct(productId, body);
  }

  deleteProduct(productId: ProductId) {
    return this.productsRepository.deleteProduct(productId);
  }

  createVariant(productId: ProductId, body: CreateVariant) {
    return this.productsRepository.createVariant(productId, body);
  }

  updateVariant(
    productId: ProductId,
    variantId: VariantId,
    body: UpdateVariant,
  ) {
    return this.productsRepository.updateVariant(productId, variantId, body);
  }

  deleteVariant(productId: ProductId, variantId: VariantId) {
    return this.productsRepository.deleteVariant(productId, variantId);
  }

  createPrepOption(productId: ProductId, body: CreatePrepOption) {
    return this.productsRepository.createPrepOption(productId, body);
  }

  updatePrepOption(
    productId: ProductId,
    prepOptionId: PrepOptionId,
    body: UpdatePrepOption,
  ) {
    return this.productsRepository.updatePrepOption(
      productId,
      prepOptionId,
      body,
    );
  }

  deletePrepOption(productId: ProductId, prepOptionId: PrepOptionId) {
    return this.productsRepository.deletePrepOption(productId, prepOptionId);
  }

  async listPublicProducts(query: PublicListProductsQuery) {
    const result = await this.productsRepository.listProducts(query, true);
    return {
      items: result.items,
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  getPublicProductById(productId: ProductId) {
    return this.productsRepository.getProductById(productId, true);
  }

  async getPublicCategories() {
    const categories = await this.productsRepository.getCategories();
    return { categories };
  }
}
