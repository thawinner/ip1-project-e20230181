import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';

export const PRODUCT_SORTS = ['name', 'quantity', 'reorder', 'cost', 'value'];

// GET /products?…: every value arrives as text, so numbers are converted first (@Type)
export class ProductQueryDto {
  @Trim()
  @IsOptional()
  @MaxLength(100, { message: 'Search can have at most 100 characters' })
  @IsString({ message: 'Search must be text' })
  search?: string;

  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'categoryId must be a whole number' })
  categoryId?: number;

  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'supplierId must be a whole number' })
  supplierId?: number;

  // "low", "out" or "low,out"
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',').filter(Boolean) : value,
  )
  @IsOptional()
  @IsIn(['low', 'out'], {
    each: true,
    message: 'stock must be low, out or both',
  })
  stock?: ('low' | 'out')[];

  @IsOptional()
  @IsIn(['active', 'archived', 'all'], {
    message: 'status must be active, archived or all',
  })
  status: 'active' | 'archived' | 'all' = 'active';

  @IsOptional()
  @IsIn(PRODUCT_SORTS, {
    message: `sort must be one of ${PRODUCT_SORTS.join(', ')}`,
  })
  sort: string = 'name';

  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'dir must be asc or desc' })
  dir: 'asc' | 'desc' = 'asc';

  @Type(() => Number)
  @IsOptional()
  @Min(1, { message: 'page must be a whole number, 1 or more' })
  @IsInt({ message: 'page must be a whole number, 1 or more' })
  page: number = 1;

  // Above 50 is cut to 50 by the service, as the contract says
  @Type(() => Number)
  @IsOptional()
  @Min(1, { message: 'perPage must be a whole number, 1 or more' })
  @IsInt({ message: 'perPage must be a whole number, 1 or more' })
  perPage: number = 10;
}
