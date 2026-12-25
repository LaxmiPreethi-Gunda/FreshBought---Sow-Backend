import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ListProductsQuery } from './catalogue.dto.js';
import { CatalogueService } from './catalogue.service.js';

@ApiTags('Catalogue')
@Controller()
@AllowAnonymous()
export class CatalogueController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get('categories')
  categories() {
    return this.catalogue.listCategories();
  }

  @Get('catalogue/products')
  products(@Query() query: ListProductsQuery) {
    return this.catalogue.listProducts(query);
  }

  @Get('catalogue/products/:idOrSlug')
  product(@Param('idOrSlug') idOrSlug: string) {
    return this.catalogue.getProduct(idOrSlug);
  }
}
