import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Unit } from '../../generated/prisma/enums.js';
import { Trim } from '../../common/trim.decorator.js';
import {
  HasAtMostTwoDecimals,
  IsAboveReorderLevel,
  IsPreferredSupplier,
} from './product-rules.js';

const SKU = 'SKU must be 3 letters, a dash and 4 digits, like DRK-0001';
const COST = 'Cost price must be 0 or more';
const REORDER = 'Reorder level must be a whole number, 0 or more';
const TARGET = 'Target level must be a whole number, 1 or more';

// The check closest to the field runs first, and its message is the one the form shows
export class CreateProductDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{3}-\d{4}$/, { message: SKU })
  @IsString({ message: SKU })
  sku: string;

  @Trim()
  @MaxLength(100, { message: 'Name can have at most 100 characters' })
  @IsString({ message: 'Name is required' })
  @IsNotEmpty({ message: 'Name is required' })
  name: string;

  @Min(1, { message: 'Choose a category' })
  @IsInt({ message: 'Choose a category' })
  categoryId: number;

  @IsOptional()
  @ArrayUnique({ message: 'Choose a supplier' })
  @IsInt({ each: true, message: 'Choose a supplier' })
  @IsArray({ message: 'Choose a supplier' })
  supplierIds?: number[];

  @IsPreferredSupplier({ message: 'Choose a preferred supplier' })
  preferredSupplierId?: number | null;

  @IsIn(Object.values(Unit), { message: 'Choose a storage unit' })
  unit: Unit;

  // Not in the contract yet: the column holds at most 8 digits before the point
  @Max(99_999_999.99, { message: 'Cost price is too high' })
  @HasAtMostTwoDecimals({
    message: 'Cost price can have at most 2 decimal places',
  })
  @Min(0, { message: COST })
  @IsNumber({}, { message: COST })
  costPrice: number;

  @Max(10_000, { message: 'Reorder level can be at most 10,000' })
  @Min(0, { message: REORDER })
  @IsInt({ message: REORDER })
  reorderLevel: number;

  @IsAboveReorderLevel({
    message: 'Target level must be higher than the reorder level',
  })
  @Max(10_000, { message: 'Target level can be at most 10,000' })
  @Min(1, { message: TARGET })
  @IsInt({ message: TARGET })
  targetLevel: number;
}
