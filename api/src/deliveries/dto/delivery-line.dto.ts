import { IsInt, Max, Min } from 'class-validator';

const QUANTITY = 'Quantity must be a whole number from 1 to 10,000';

// One product of a delivery; also the body of POST /deliveries/:id/lines
export class DeliveryLineDto {
  @Min(1, { message: 'Choose a product' })
  @IsInt({ message: 'Choose a product' })
  productId: number;

  @Max(10_000, { message: QUANTITY })
  @Min(1, { message: QUANTITY })
  @IsInt({ message: QUANTITY })
  quantity: number;
}
