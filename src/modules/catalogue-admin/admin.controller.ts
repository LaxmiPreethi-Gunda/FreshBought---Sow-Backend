import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { RbacGuard } from '../rbac/rbac.guard.js';
import { RequirePermissions } from '../rbac/require-permissions.decorator.js';
import * as dto from './admin.dto.js';
import {
  CatalogueAdminService,
  newImageName,
  UPLOAD_DIR,
} from './admin.service.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const uuid = new ParseUUIDPipe();

@ApiTags('Catalogue admin')
@UseGuards(RbacGuard)
@Controller('admin')
export class CatalogueAdminController {
  constructor(private readonly svc: CatalogueAdminService) {}

  // ── categories ────────────────────────────────────────────────────────────────

  @Get('categories')
  categories() {
    return this.svc.listCategories();
  }

  @Post('categories')
  @RequirePermissions('products:create')
  createCategory(
    @Body() d: dto.CreateCategoryDto,
    @Session() session: UserSession,
  ) {
    return this.svc.createCategory(d, session.user.id);
  }

  @Patch('categories/:id')
  @RequirePermissions('products:update')
  updateCategory(
    @Param('id', uuid) id: string,
    @Body() d: dto.UpdateCategoryDto,
    @Session() session: UserSession,
  ) {
    return this.svc.updateCategory(id, d, session.user.id);
  }

  // ── products ──────────────────────────────────────────────────────────────────

  @Get('products')
  @RequirePermissions('products:read')
  products(@Query() q: dto.AdminListProductsQuery) {
    return this.svc.listProducts(q);
  }

  @Get('products/:idOrSlug')
  @RequirePermissions('products:read')
  product(@Param('idOrSlug') id: string) {
    return this.svc.getProduct(id);
  }

  @Post('products')
  @RequirePermissions('products:create')
  createProduct(
    @Body() d: dto.CreateProductDto,
    @Session() session: UserSession,
  ) {
    return this.svc.createProduct(d, session.user.id);
  }

  @Patch('products/:id')
  @RequirePermissions('products:update')
  updateProduct(
    @Param('id', uuid) id: string,
    @Body() d: dto.UpdateProductDto,
    @Session() session: UserSession,
  ) {
    return this.svc.updateProduct(id, d, session.user.id);
  }

  @Patch('products/:id/price')
  @RequirePermissions('products:update')
  setPrice(
    @Param('id', uuid) id: string,
    @Body() d: dto.SetPriceDto,
    @Session() session: UserSession,
  ) {
    return this.svc.setPrice(id, d, session.user.id);
  }

  @Delete('products/:id')
  @HttpCode(200)
  @RequirePermissions('products:delete')
  archive(@Param('id', uuid) id: string, @Session() session: UserSession) {
    return this.svc.archiveProduct(id, session.user.id);
  }

  // ── variants ─────────────────────────────────────────────────────────────────

  @Post('products/:id/variants')
  @RequirePermissions('products:update')
  addVariant(
    @Param('id', uuid) id: string,
    @Body() d: dto.CreateVariantDto,
    @Session() session: UserSession,
  ) {
    return this.svc.addVariant(id, d, session.user.id);
  }

  @Patch('products/:id/variants/:variantId')
  @RequirePermissions('products:update')
  updateVariant(
    @Param('id', uuid) id: string,
    @Param('variantId', uuid) v: string,
    @Body() d: dto.UpdateVariantDto,
    @Session() session: UserSession,
  ) {
    return this.svc.updateVariant(id, v, d, session.user.id);
  }

  @Delete('products/:id/variants/:variantId')
  @HttpCode(200)
  @RequirePermissions('products:delete')
  deleteVariant(
    @Param('id', uuid) id: string,
    @Param('variantId', uuid) v: string,
    @Session() session: UserSession,
  ) {
    return this.svc.deleteVariant(id, v, session.user.id);
  }

  // ── prep options ──────────────────────────────────────────────────────────────

  @Post('products/:id/prep-options')
  @RequirePermissions('products:update')
  addPrep(
    @Param('id', uuid) id: string,
    @Body() d: dto.CreatePrepOptionDto,
    @Session() session: UserSession,
  ) {
    return this.svc.addPrepOption(id, d, session.user.id);
  }

  @Patch('products/:id/prep-options/:optionId')
  @RequirePermissions('products:update')
  updatePrep(
    @Param('id', uuid) id: string,
    @Param('optionId', uuid) o: string,
    @Body() d: dto.UpdatePrepOptionDto,
    @Session() session: UserSession,
  ) {
    return this.svc.updatePrepOption(id, o, d, session.user.id);
  }

  @Delete('products/:id/prep-options/:optionId')
  @HttpCode(200)
  @RequirePermissions('products:delete')
  deletePrep(
    @Param('id', uuid) id: string,
    @Param('optionId', uuid) o: string,
    @Session() session: UserSession,
  ) {
    return this.svc.deletePrepOption(id, o, session.user.id);
  }

  // ── images ────────────────────────────────────────────────────────────────────

  @Post('products/:id/images')
  @RequirePermissions('products:update')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        altText: { type: 'string' },
        isPrimary: { type: 'boolean' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: UPLOAD_DIR,
        filename: (_req, file, cb) => cb(null, newImageName(file.mimetype)),
      }),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
      fileFilter: (_req, file, cb) =>
        IMAGE_TYPES.includes(file.mimetype)
          ? cb(null, true)
          : cb(
              new BadRequestException(
                'Only jpg, png or webp images are allowed',
              ),
              false,
            ),
    }),
  )
  addImage(
    @Param('id', uuid) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() d: dto.UploadImageDto,
    @Session() session: UserSession,
  ) {
    return this.svc.addImage(id, file, d, session.user.id);
  }

  @Patch('products/:id/images/:imageId')
  @RequirePermissions('products:update')
  updateImage(
    @Param('id', uuid) id: string,
    @Param('imageId', uuid) i: string,
    @Body() d: dto.UpdateImageDto,
    @Session() session: UserSession,
  ) {
    return this.svc.updateImage(id, i, d, session.user.id);
  }

  @Delete('products/:id/images/:imageId')
  @HttpCode(200)
  @RequirePermissions('products:delete')
  deleteImage(
    @Param('id', uuid) id: string,
    @Param('imageId', uuid) i: string,
    @Session() session: UserSession,
  ) {
    return this.svc.deleteImage(id, i, session.user.id);
  }
}
