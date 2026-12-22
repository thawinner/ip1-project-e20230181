import { PartialType } from '@nestjs/mapped-types';
import { CreateProductDto } from './create-product.dto.js';

// Any of the POST fields. The rules that compare two fields (preferred supplier, target above reorder)
// are checked again by the service against the saved product, because one of the two may be left out.
export class UpdateProductDto extends PartialType(CreateProductDto, {
  skipNullProperties: false,
}) {}
