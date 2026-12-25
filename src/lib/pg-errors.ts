import { BadRequestException, ConflictException } from '@nestjs/common';

export function mapDbError(error: unknown): never {
  const err = error as any;
  if (err?.code === '23505')
    throw new ConflictException('This record already exists');
  if (err?.code === '23503')
    throw new BadRequestException('A related record was not found');
  if (err?.code === '23514')
    throw new BadRequestException('This value is not allowed');
  throw error;
}
