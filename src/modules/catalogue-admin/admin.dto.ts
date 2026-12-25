import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };
const toBool = ({ value }: { value: unknown }) =>
  value === 'true' || value === true
    ? true
    : value === 'false' || value === false
      ? false
      : value;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ---------- Categories ----------
export class CreateCategoryDto {
  @IsString() @Length(2, 100) name: string;
  @IsOptional()
  @Matches(SLUG, {
    message: 'slug must be lowercase letters, numbers and hyphens',
  })
  slug?: string;
  @IsOptional() @IsString() @MaxLength(200) subtitle?: string;
  @IsOptional() @IsString() @MaxLength(500) imageUrl?: string;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateCategoryDto {
  @IsOptional() @IsString() @Length(2, 100) name?: string;
  @IsOptional() @Matches(SLUG) slug?: string;
  @IsOptional() @IsString() @MaxLength(200) subtitle?: string;
  @IsOptional() @IsString() @MaxLength(500) imageUrl?: string;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

// ---------- Variants ----------
export class CreateVariantDto {
  @IsString() @Length(1, 100) variantName: string;
  @IsString() @Length(1, 50) sku: string;
  @IsOptional() @IsNumber(money) priceAdjustment?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) weight?: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
}
export class UpdateVariantDto {
  @IsOptional() @IsString() @Length(1, 100) variantName?: string;
  @IsOptional() @IsString() @Length(1, 50) sku?: string;
  @IsOptional() @IsNumber(money) priceAdjustment?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) weight?: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
}

// ---------- Prep options ----------
export class CreatePrepOptionDto {
  @IsString() @Length(1, 100) optionName: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsNumber(money) @Min(0) preparationFee?: number;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
}
export class UpdatePrepOptionDto {
  @IsOptional() @IsString() @Length(1, 100) optionName?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsNumber(money) @Min(0) preparationFee?: number;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
}

// ---------- Products ----------
const BASIS = ['per_kg', 'per_unit', 'fixed'];

/** Display fields the storefront needs; stored in products.attributes (JSONB). */
class ProductDisplayFields {
  @ApiPropertyOptional({ example: 'MARKET FRESH' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  tag?: string;
  @ApiPropertyOptional({ example: 'ATLANTIC · SKIN-ON' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  origin?: string;
  @ApiPropertyOptional({ example: 'Price per kg of whole weight' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  pricingLabel?: string;
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  minKg?: number;
  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  maxKg?: number;
  @ApiPropertyOptional({ description: 'Show on the homepage' })
  @IsOptional()
  @IsBoolean()
  featured?: boolean;
  @ApiPropertyOptional({
    description: 'Any other attributes (merged into existing)',
  })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, any>;
}

export class CreateProductDto extends ProductDisplayFields {
  @IsUUID() categoryId: string;
  @IsString() @Length(2, 150) productName: string;
  @IsOptional()
  @Matches(SLUG, {
    message: 'slug must be lowercase letters, numbers and hyphens',
  })
  slug?: string;
  @IsString() @Length(1, 50) sku: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsString() @MaxLength(100) species?: string;
  @IsString() @Length(1, 30) unit: string;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  weightStep?: number;
  @IsIn(BASIS) pricingBasis: string;
  @IsNumber(money) @Min(0) @Max(100000) basePrice: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CreatePrepOptionDto)
  prepOptions?: CreatePrepOptionDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateVariantDto)
  variants?: CreateVariantDto[];
}

export class UpdateProductDto extends ProductDisplayFields {
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsString() @Length(2, 150) productName?: string;
  @IsOptional() @Matches(SLUG) slug?: string;
  @IsOptional() @IsString() @Length(1, 50) sku?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsString() @MaxLength(100) species?: string;
  @IsOptional() @IsString() @Length(1, 30) unit?: string;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  weightStep?: number;
  @IsOptional() @IsIn(BASIS) pricingBasis?: string;
  @IsOptional() @IsNumber(money) @Min(0) @Max(100000) basePrice?: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
}

export class SetPriceDto {
  @IsNumber(money) @Min(0) @Max(100000) basePrice: number;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class AdminListProductsQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(120) category?: string;
  @IsOptional() @Transform(toBool) @IsBoolean() hidden?: boolean; // true = only hidden/unavailable products
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

// ---------- Images ----------
export class UploadImageDto {
  @IsOptional() @IsString() @MaxLength(200) altText?: string;
  @IsOptional() @Transform(toBool) @IsBoolean() isPrimary?: boolean;
}
export class UpdateImageDto {
  @IsOptional() @IsString() @MaxLength(200) altText?: string;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}
