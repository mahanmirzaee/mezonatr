import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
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

  // Pack chosen on the product page. A cart line is variant + pack, so
  // the same variant can be ordered once as REGULAR and once as GIFT.
  // Absent means REGULAR (older clients). The order's gift flag is
  // DERIVED from these values by the service, never sent directly.
  @IsOptional()
  @IsIn(['REGULAR', 'GIFT'])
  packType?: 'REGULAR' | 'GIFT';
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

  // Gift pack (free). Whether an order is a gift is DERIVED by the
  // service from the items' packType — a client-sent isGift is never
  // trusted. The field stays accepted only so a stale client that
  // still sends it is not rejected by the whitelist pipe; it is
  // ignored. When the derived flag is set, the recipient fields become
  // the shipping destination and are REQUIRED — that requirement is a
  // business rule, so OrdersService enforces it (like stock/discount
  // rules); the decorators here only pin the shape of each field.
  // For a non-gift order every gift field is ignored.
  @IsOptional()
  @IsBoolean()
  isGift?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  giftRecipientName?: string;

  @IsOptional()
  @Matches(/^09\d{9}$/, { message: 'شماره موبایل گیرنده معتبر نیست' })
  giftRecipientPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  giftRecipientCity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  giftRecipientAddress?: string;

  // Optional text written on the gift card inside the package.
  @IsOptional()
  @IsString()
  @MaxLength(500)
  giftMessage?: string;

  // false = anonymous gift: the sender's name must not appear on the
  // card or the parcel. Defaults to true when omitted.
  @IsOptional()
  @IsBoolean()
  giftShowSenderName?: boolean;
}

/**
 * «اعمال کد» preview at checkout: the code plus the basket subtotal
 * as the client sees it. The answer is advisory (order creation
 * re-validates from server-side prices), so the subtotal is only
 * shape-checked and clamped again in the service.
 */
export class ValidateCouponDto {
  @IsString()
  @MaxLength(40)
  code!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  subtotalToman?: number;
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
