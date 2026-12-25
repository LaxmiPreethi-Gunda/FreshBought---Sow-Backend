import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsUUID,
  Max,
  ValidateNested,
} from 'class-validator';

export const SUBSTITUTIONS = ['ask', 'none'] as const;
export type Substitution = (typeof SUBSTITUTIONS)[number];

export class AddCartItemDto {
  @ApiProperty() @IsUUID() productId: string;

  @ApiProperty({
    example: 2,
    description: 'kg for weight-based products, or number of units/packs',
  })
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  @Max(1000)
  quantity: number;

  @ApiPropertyOptional() @IsOptional() @IsUUID() variantId?: string;
  @ApiPropertyOptional({ description: 'Cleaning / cutting option id' })
  @IsOptional()
  @IsUUID()
  prepOptionId?: string;
  @ApiPropertyOptional({ enum: SUBSTITUTIONS, default: 'ask' })
  @IsOptional()
  @IsIn(SUBSTITUTIONS as unknown as string[])
  substitutionPreference?: Substitution;
}

export class UpdateCartItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  @Max(1000)
  quantity?: number;
  @ApiPropertyOptional({
    nullable: true,
    description: 'New prep option id, or null to remove the prep option',
  })
  @IsOptional()
  @IsUUID()
  prepOptionId?: string | null;
  @ApiPropertyOptional({ enum: SUBSTITUTIONS })
  @IsOptional()
  @IsIn(SUBSTITUTIONS as unknown as string[])
  substitutionPreference?: Substitution;
}

export class SetSubstitutionDto {
  @ApiProperty({ enum: SUBSTITUTIONS })
  @IsIn(SUBSTITUTIONS as unknown as string[])
  substitutionPreference: Substitution;
}

export class MergeCartDto {
  @ApiProperty({
    type: [AddCartItemDto],
    description: 'Items from the guest (browser) cart, sent right after login',
  })
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AddCartItemDto)
  items: AddCartItemDto[];
}
