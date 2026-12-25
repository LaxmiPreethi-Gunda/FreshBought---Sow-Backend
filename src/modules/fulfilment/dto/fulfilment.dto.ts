import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const ORDER_STATUSES = [
  'draft',
  'payment_pending',
  'placed',
  'accepted',
  'picking',
  'preparing',
  'weighed',
  'packed',
  'ready_for_dispatch',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'partially_fulfilled',
  'delivery_failed',
  'refunded',
  'partially_refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ITEM_STATUSES = [
  'requested',
  'reserved',
  'picked',
  'substituted_pending_approval',
  'weighed',
  'fulfilled',
  'rejected',
  'unavailable',
  'refunded',
] as const;

export const PREP_STATUSES = ['not_started', 'in_progress', 'done'] as const;
export const SUBSTITUTION_PREFERENCES = [
  'ask_me',
  'allow_similar',
  'no_substitute',
] as const;

export class OrdersQuery {
  @IsOptional() @IsIn([...ORDER_STATUSES]) status?: string;
  @IsOptional() @IsDateString() deliveryDate?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class PrepStatusDto {
  @IsIn([...PREP_STATUSES]) prepStatus: string;
}

export class LotWeightInput {
  @IsUUID() lotId: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) weight: number;
}
export class WeighLineInput {
  @IsUUID() orderItemId: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) finalWeight: number;
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LotWeightInput)
  lots: LotWeightInput[];
}
export class WeighOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => WeighLineInput)
  items: WeighLineInput[];
}

export class PackOrderDto {
  @IsBoolean() qcPassed: boolean;
  @IsOptional() @IsString() @MaxLength(100) sealCode?: string;
}

export class CancelOrderDto {
  @IsString() @MaxLength(500) reason: string;
}

export class ProposeSubstitutionDto {
  @IsUUID() substituteProductId: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class SubstitutionAnswerDto {
  @IsBoolean() approve: boolean;
}

export class RaiseExceptionDto {
  @IsIn([
    'short_weight',
    'out_of_stock',
    'payment_failed',
    'customer_unreachable',
    'late_dispatch',
    'spoilage',
    'recall',
    'other',
  ])
  exceptionType: string;
  @IsOptional() @IsUUID() orderItemId?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}
export class ExceptionsQuery {
  @IsOptional() @IsIn(['open', 'in_progress', 'resolved']) status?: string;
}
