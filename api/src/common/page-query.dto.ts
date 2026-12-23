import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export const MAX_PER_PAGE = 50;

// page and perPage for every list that answers { items, total, page, perPage }
export class PageQueryDto {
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
