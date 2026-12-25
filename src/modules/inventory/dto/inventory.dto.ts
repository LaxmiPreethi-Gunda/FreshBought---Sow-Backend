import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

// ── Suppliers ────────────────────────────────────────────────────────────────

export class CreateSupplierDto {
  @IsString() @MaxLength(150) supplierName: string;
  @IsOptional() @IsString() @MaxLength(100) contactName?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() @MaxLength(10) postalCode?: string;
  @IsOptional() @IsString() country?: string;
}
export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {
  @IsOptional()
  @IsIn(['active', 'inactive', 'suspended'])
  supplierStatus?: string;
}

// ── Purchase orders ───────────────────────────────────────────────────────────

export class PurchaseOrderItemInput {
  @IsUUID() productId: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) orderedQuantity: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) unitCost: number;
}
export class CreatePurchaseOrderDto {
  @IsUUID() supplierId: string;
  @IsOptional() @IsDateString() expectedDeliveryDate?: string;
  @IsOptional() @IsString() notes?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderItemInput)
  items: PurchaseOrderItemInput[];
}
export class UpdatePurchaseOrderStatusDto {
  @IsIn(['submitted', 'confirmed', 'cancelled']) status: string;
}

// ── Lots ──────────────────────────────────────────────────────────────────────

export class ReceiveLotDto {
  @IsUUID() productId: string;
  @IsUUID() supplierId: string;
  @IsString() @MaxLength(100) lotCode: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) receivedQuantity: number;
  @IsOptional() @IsUUID() purchaseOrderItemId?: string;
  @IsOptional() @IsDateString() expiryDate?: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsString() originCountry?: string;
  @IsOptional() @IsString() storageLocation?: string;
  @IsOptional() @IsObject() provenance?: Record<string, unknown>;
}
export class QualityCheckDto {
  @IsIn(['passed', 'failed', 'quarantined']) result: string;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(-50)
  @Max(50)
  temperatureCelsius?: number;
  @IsOptional() @IsString() notes?: string;
}
export class AdjustStockDto {
  @IsNumber({ maxDecimalPlaces: 3 }) quantityDelta: number;
  @IsIn(['adjustment', 'damage', 'return']) type: string;
  @IsString() @MaxLength(500) cause: string;
}
export class RecallLotDto {
  @IsString() @MaxLength(500) reason: string;
}

// ── List filters ──────────────────────────────────────────────────────────────

export class LotsQuery {
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional()
  @IsIn([
    'quality_hold',
    'available',
    'allocated',
    'depleted',
    'rejected',
    'recalled',
    'expired',
    'disposed',
  ])
  status?: string;
  @IsOptional()
  @IsIn(['pending', 'passed', 'failed', 'quarantined'])
  qcStatus?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}
export class MovementsQuery {
  @IsOptional() @IsUUID() lotId?: string;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
}
export class RecallQuery {
  @IsOptional() @IsIn(['json', 'csv']) format?: string;
}
