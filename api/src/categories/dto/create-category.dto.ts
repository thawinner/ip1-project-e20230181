import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/trim.decorator.js';

// The check closest to the field runs first, and its message is the one the form shows
export class CreateCategoryDto {
  @Trim()
  @MaxLength(50, { message: 'Name can have at most 50 characters' })
  @IsString({ message: 'Name is required' })
  @IsNotEmpty({ message: 'Name is required' })
  name: string;

  @Trim()
  @IsOptional()
  @MaxLength(200, { message: 'Description can have at most 200 characters' })
  @IsString({ message: 'Description must be text' })
  description?: string;
}
