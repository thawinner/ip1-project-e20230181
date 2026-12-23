import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';
import { DeliveryLineDto } from './delivery-line.dto.js';

// The check closest to the field runs first, and its message is the one the form shows
export class CreateDeliveryDto {
  @Min(1, { message: 'Choose the supplier who delivered' })
  @IsInt({ message: 'Choose the supplier who delivered' })
  supplierId: number;

  // Left out or "" is saved as null
  @Trim()
  @IsOptional()
  @MaxLength(30, { message: 'Invoice number can have at most 30 characters' })
  @IsString({ message: 'Invoice number must be text' })
  invoiceNo?: string | null;

  // Each line is checked with DeliveryLineDto; a wrong line answers fields like "lines.1.quantity"
  @ValidateNested({ each: true })
  @Type(() => DeliveryLineDto)
  @ArrayUnique((line: DeliveryLineDto) => line?.productId ?? line, {
    message: 'A product can be on a delivery only once',
  })
  // Not in the contract's messages yet (the contract says 1–50 lines)
  @ArrayMaxSize(50, { message: 'A delivery can have at most 50 products' })
  @ArrayMinSize(1, { message: 'Add at least one product' })
  @IsArray({ message: 'Add at least one product' })
  lines: DeliveryLineDto[];
}
