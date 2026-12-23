import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, Matches } from 'class-validator';
import { PageQueryDto } from '../../common/page-query.dto.js';

const SINCE = 'since must be a date like 2026-11-24';

// GET /deliveries?supplierId=&since=&page=&perPage=
export class DeliveryQueryDto extends PageQueryDto {
  @Type(() => Number)
  @IsOptional()
  @IsInt({ message: 'supplierId must be a whole number' })
  supplierId?: number;

  // A day in Phnom Penh time: deliveries received on that day or later
  @IsOptional()
  @IsISO8601({ strict: true }, { message: SINCE })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: SINCE })
  since?: string;
}
