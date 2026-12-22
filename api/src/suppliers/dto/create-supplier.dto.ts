import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { RemoveSpaces, Trim } from '../../common/trim.decorator.js';

// Left out or "" = no value, so these checks run only when there is one
const filledIn = (value: unknown) =>
  value !== undefined && value !== null && value !== '';

export class CreateSupplierDto {
  @Trim()
  @MaxLength(80, { message: 'Name can have at most 80 characters' })
  @IsString({ message: 'Name is required' })
  @IsNotEmpty({ message: 'Name is required' })
  name: string;

  @RemoveSpaces()
  @ValidateIf((o: CreateSupplierDto) => filledIn(o.phone))
  @Matches(/^0\d{8,9}$/, {
    message: 'Phone must be 9 or 10 digits and start with 0',
  })
  phone?: string;

  @Trim()
  @ValidateIf((o: CreateSupplierDto) => filledIn(o.email))
  @MaxLength(100, { message: 'Email can have at most 100 characters' })
  @IsEmail({}, { message: 'Email is not valid' })
  email?: string;

  @Trim()
  @IsOptional()
  @MaxLength(200, { message: 'Address can have at most 200 characters' })
  @IsString({ message: 'Address must be text' })
  address?: string;
}
