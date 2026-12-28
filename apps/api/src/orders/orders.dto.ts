import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class OrderItemDto {
  @IsString()
  variantId!: string;

  @IsInt()
  @Min(1)
  // Per-line cap (review fix): one line may not claim an unbounded quantity.
  @Max(20)
  quantity!: number;
}

export class CreateOrderDto {
  @IsString()
  @MaxLength(80)
  customerName!: string;

  @Matches(/^09\d{9}$/, { message: 'شماره موبایل معتبر نیست' })
  phone!: string;

  @IsString()
  @MaxLength(60)
  city!: string;

  @IsString()
  @MaxLength(500)
  address!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  discountCode?: string;

  // Optional: used only so the customer can track this order later
  // (signed-in customers fall back to their account email instead).
  @IsOptional()
  @IsEmail()
  @MaxLength(120)
  email?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];
}

/**
 * Order-tracking lookup: order number and tracking code must match
 * the same order (owner decision 2026-12-28: two fields are enough —
 * the 12-character tracking code is the unguessable secret and the
 * endpoint is throttled). Validation only checks shape;
 * OrdersService.track answers one generic 404 for every mismatch.
 */
export class TrackOrderDto {
  @IsString()
  @MaxLength(20)
  orderNumber!: string;

  @IsString()
  @MaxLength(40)
  trackingCode!: string;
}
