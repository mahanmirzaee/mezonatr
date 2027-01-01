import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { DiscountCodeType, OrderStatus, ReviewStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AnalyticsService } from '../analytics/analytics.service';
import { AdminGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_DISCOUNT_PERCENT } from '../products/product-rules';

export class UpdateVariantDto {
  /**
   * Price in تومان. Omit to leave unchanged; send null to clear it back to
   * «قیمت به‌زودی» (unorderable). Zero is rejected: a free order must never
   * be created by an empty/typo price field.
   */
  @IsOptional()
  @IsInt()
  @Min(1, { message: 'قیمت باید بیشتر از صفر باشد؛ برای «قیمت به‌زودی» قیمت را خالی کنید' })
  priceToman?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}

export class UpdateReviewStatusDto {
  @IsEnum(ReviewStatus)
  status!: ReviewStatus;
}

export class UpdateProductDiscountDto {
  /** Whole percent, 0 (no discount) to 90. Applies to every variant. */
  @IsInt({ message: 'درصد تخفیف باید یک عدد صحیح باشد' })
  @Min(0, { message: 'درصد تخفیف نمی‌تواند منفی باشد' })
  @Max(MAX_DISCOUNT_PERCENT, {
    message: `درصد تخفیف نمی‌تواند بیشتر از ${MAX_DISCOUNT_PERCENT} باشد`,
  })
  discountPercent!: number;
}

export class UpdateOutOfStockDto {
  /** The manual «ناموجود» switch for the whole product. */
  @IsBoolean({ message: 'وضعیت ناموجود باید مشخص باشد' })
  manualOutOfStock!: boolean;
}

export class CreateDiscountCodeDto {
  /**
   * The code customers type at checkout. Latin letters, digits, dash
   * and underscore only, so it survives being read aloud or retyped
   * from a screenshot; lookup is an exact match after trimming.
   */
  @IsString()
  @MinLength(3, { message: 'کد تخفیف باید دست‌کم ۳ نویسه باشد' })
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'کد تخفیف فقط می‌تواند حرف و عدد لاتین، خط تیره و زیرخط باشد',
  })
  code!: string;

  @IsEnum(DiscountCodeType, { message: 'نوع کد تخفیف معتبر نیست' })
  type!: DiscountCodeType;

  /**
   * PERCENT: a whole percent (1–90, checked in the handler because the
   * range depends on the type). FIXED: a تومان amount (≥ ۱۰۰۰).
   */
  @IsInt({ message: 'مقدار کد تخفیف باید یک عدد صحیح باشد' })
  @Min(1, { message: 'مقدار کد تخفیف باید بیشتر از صفر باشد' })
  value!: number;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'حداقل مبلغ سفارش باید بیشتر از صفر باشد' })
  minOrderToman?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'سقف استفاده باید دست‌کم ۱ باشد' })
  maxUses?: number | null;

  /** ISO date string; null/absent = no expiry. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  expiresAt?: string | null;
}

export class UpdateDiscountCodeDto {
  @IsBoolean({ message: 'وضعیت فعال‌بودن باید مشخص باشد' })
  isActive!: boolean;
}

/**
 * Allowed order-status transitions. Anything not listed is rejected, so a
 * delivered order cannot jump back to «در انتظار» and a cancelled order is
 * final. Cancelling is allowed only before shipment; it restores stock.
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [OrderStatus.CONFIRMED, OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  AWAITING_CARD_PAYMENT: [
    OrderStatus.PAID,
    OrderStatus.CONFIRMED,
    OrderStatus.CANCELLED,
  ],
  PAID: [OrderStatus.CONFIRMED, OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  CONFIRMED: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  SHIPPED: [OrderStatus.DELIVERED],
  DELIVERED: [],
  CANCELLED: [],
};

/** Statuses from which cancelling restores the decremented stock. */
export const CANCELLABLE_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.AWAITING_CARD_PAYMENT,
  OrderStatus.PAID,
  OrderStatus.CONFIRMED,
];

export function isTransitionAllowed(from: OrderStatus, to: OrderStatus): boolean {
  return from === to || ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}

export interface CustomerOrderRow {
  userId: string | null;
  customerName: string;
  phone: string;
  customerEmail: string | null;
  totalToman: number;
  createdAt: Date;
}

export interface CustomerSummary {
  key: string;
  name: string;
  phone: string;
  email: string | null;
  ordersCount: number;
  totalSpentToman: number;
  lastOrderAt: Date;
}

/**
 * Group orders into customers for the admin «مشتری‌ها» list. Identity
 * is the account when the order carries one, otherwise the phone
 * number (guest checkout always requires it). Rows must arrive
 * newest-first: the first row seen for a customer supplies the
 * display name/contact and the last-order date. Pure and exported so
 * the grouping is unit-tested without a database.
 */
export function aggregateCustomers(
  orders: CustomerOrderRow[],
  limit = 200,
): CustomerSummary[] {
  const byKey = new Map<string, CustomerSummary>();
  for (const order of orders) {
    const key = order.userId ? `user:${order.userId}` : `phone:${order.phone}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.ordersCount += 1;
      existing.totalSpentToman += order.totalToman;
    } else {
      byKey.set(key, {
        key,
        name: order.customerName,
        phone: order.phone,
        email: order.customerEmail,
        ordersCount: 1,
        totalSpentToman: order.totalToman,
        lastOrderAt: order.createdAt,
      });
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.totalSpentToman - a.totalSpentToman)
    .slice(0, limit);
}

/**
 * Admin endpoints for prices, stock and orders. The admin panel in the
 * web app (apps/web/app/admin) is built on these; the guard is real and
 * the role is checked against the database.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    // Optional so unit tests can construct the controller with Prisma
    // only; the module always provides it in the real app.
    @Optional()
    private readonly analytics?: AnalyticsService,
  ) {}

  /**
   * Paginated, searchable order list (no longer just the last 100).
   * Search matches customer name, phone, city or the order id itself;
   * status filters to one order state. Legacy skip/take still work.
   */
  @Get('orders')
  async orders(
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
    @Query('search') searchRaw?: string,
    @Query('status') statusRaw?: string,
    @Query('skip') skipRaw?: string,
    @Query('take') takeRaw?: string,
    @Query('from') fromRaw?: string,
    @Query('to') toRaw?: string,
    @Query('city') cityRaw?: string,
  ) {
    const pageSize = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(pageSizeRaw ?? takeRaw ?? '20', 10) || 20,
      ),
    );
    const skipFromPage =
      (Math.max(1, Number.parseInt(pageRaw ?? '1', 10) || 1) - 1) * pageSize;
    const skip =
      skipRaw !== undefined
        ? Math.max(0, Number.parseInt(skipRaw, 10) || 0)
        : skipFromPage;
    const page = Math.floor(skip / pageSize) + 1;

    const where: Record<string, unknown> = {};
    const status = statusRaw?.trim().toUpperCase();
    if (status && Object.values(OrderStatus).includes(status as OrderStatus)) {
      where.status = status;
    }
    const city = cityRaw?.trim();
    if (city) where.city = { contains: city, mode: 'insensitive' as const };
    const from = fromRaw ? new Date(fromRaw) : null;
    const to = toRaw ? new Date(toRaw) : null;
    if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
      where.createdAt = {
        ...(from && !Number.isNaN(from.getTime()) ? { gte: from } : {}),
        ...(to && !Number.isNaN(to.getTime()) ? { lte: to } : {}),
      };
    }
    const search = searchRaw?.trim();
    if (search) {
      const contains = { contains: search, mode: 'insensitive' as const };
      where.OR = [
        { customerName: contains },
        { phone: { contains: search } },
        { city: contains },
        { id: { contains: search } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.order.count({ where: where as never }),
      this.prisma.order.findMany({
        where: where as never,
        orderBy: { createdAt: 'desc' },
        include: {
          items: {
            include: {
              variant: {
                include: { product: { select: { nameFa: true, slug: true } } },
              },
            },
          },
        },
        skip,
        take: pageSize,
      }),
    ]);
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }


  /**
   * Real reporting numbers for the admin panel, computed from actual
   * orders (cancelled excluded from sales) and variant stock.
   * Sales days use Tehran time so «today» matches the shop's day.
   */
  @Get('stats')
  async stats() {
    const [orders, variants] = await Promise.all([
      this.prisma.order.findMany({
        select: {
          status: true, totalToman: true, createdAt: true,
          items: { select: { quantity: true, variant: { select: { volumeMl: true, product: { select: { nameFa: true } } } } } },
        },
      }),
      this.prisma.productVariant.findMany({
        where: { stock: { lte: 3 } },
        orderBy: { stock: 'asc' },
        take: 30,
        select: { id: true, volumeMl: true, stock: true, product: { select: { nameFa: true } } },
      }),
    ]);
    const tehranDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(d);
    const now = new Date();
    const today = tehranDay(now);
    // Persian month start approximated by Tehran Gregorian month is wrong;
    // compute Jalali year-month via fa-IR calendar for grouping instead.
    const jalaliMonth = (d: Date) => new Intl.DateTimeFormat('fa-IR-u-nu-latn', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit' }).format(d);
    const thisMonth = jalaliMonth(now);
    const live = orders.filter((o) => o.status !== OrderStatus.CANCELLED);
    const sum = (list: typeof live) => list.reduce((a, o) => a + o.totalToman, 0);
    const days = (count: number) => Array.from({ length: count }, (_, i) => {
      const d = new Date(now.getTime() - (count - 1 - i) * 86_400_000);
      const key = tehranDay(d);
      const dayOrders = live.filter((o) => tehranDay(o.createdAt) === key);
      return { date: key, salesToman: sum(dayOrders), orders: dayOrders.length };
    });
    const best = new Map<string, { nameFa: string; quantity: number }>();
    for (const o of live) for (const item of o.items) {
      const name = item.variant.product.nameFa;
      const cur = best.get(name) ?? { nameFa: name, quantity: 0 };
      cur.quantity += item.quantity; best.set(name, cur);
    }
    return {
      salesTodayToman: sum(live.filter((o) => tehranDay(o.createdAt) === today)),
      salesThisMonthToman: sum(live.filter((o) => jalaliMonth(o.createdAt) === thisMonth)),
      totalOrders: orders.length,
      pendingOrders: orders.filter((o) => o.status === OrderStatus.PENDING || o.status === OrderStatus.AWAITING_CARD_PAYMENT).length,
      averageOrderToman: live.length ? Math.round(sum(live) / live.length) : 0,
      last7Days: days(7),
      last30Days: days(30),
      bestsellers: [...best.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 8),
      lowStock: variants.map((v) => ({ id: v.id, nameFa: v.product.nameFa, volumeMl: v.volumeMl, stock: v.stock })),
    };
  }

  /**
   * Full catalog WITH exact stock, for the admin panel only. The public
   * products API no longer exposes exact counts to customers.
   */
  @Get('products')
  products() {
    return this.prisma.product.findMany({
      orderBy: [{ isBestseller: 'desc' }, { createdAt: 'desc' }],
      include: { variants: { orderBy: { volumeMl: 'asc' } } },
    });
  }

  @Patch('orders/:id/status')
  async updateOrderStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException('سفارش پیدا نشد');
    }
    // Idempotent: setting the same status again is a no-op, so a double
    // cancel can never restore stock twice.
    if (order.status === dto.status) {
      return order;
    }
    if (!isTransitionAllowed(order.status, dto.status)) {
      throw new BadRequestException(
        `تغییر وضعیت سفارش از «${order.status}» به «${dto.status}» مجاز نیست`,
      );
    }

    const fromStatus = order.status;
    return this.prisma.$transaction(async (tx) => {
      // Conditional update: only the request that actually moves the order
      // out of its current status proceeds; a concurrent duplicate sees
      // count 0 and does not touch stock again.
      const moved = await tx.order.updateMany({
        where: { id, status: fromStatus },
        data: { status: dto.status },
      });
      if (moved.count !== 1) {
        throw new BadRequestException(
          'وضعیت سفارش هم‌زمان تغییر کرده است؛ صفحه را تازه کنید',
        );
      }
      if (
        dto.status === OrderStatus.CANCELLED &&
        CANCELLABLE_STATUSES.includes(fromStatus)
      ) {
        for (const item of order.items) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
      return tx.order.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      });
    });
  }

  /**
   * Review moderation queue. Reviews are born PENDING and only become
   * public (storefront + structured data) once approved here; rejected
   * ones stay visible to the admin for the record. The status filter
   * accepts one ReviewStatus; an unknown value is ignored (all rows),
   * mirroring the orders list.
   */
  @Get('reviews')
  async reviews(@Query('status') statusRaw?: string) {
    const where: { status?: ReviewStatus } = {};
    const status = statusRaw?.trim().toUpperCase();
    if (status && Object.values(ReviewStatus).includes(status as ReviewStatus)) {
      where.status = status as ReviewStatus;
    }
    const [total, items] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          product: { select: { nameFa: true, slug: true } },
          user: { select: { name: true, email: true, phone: true } },
        },
      }),
    ]);
    return { items, total };
  }

  @Patch('reviews/:id/status')
  async updateReviewStatus(
    @Param('id') id: string,
    @Body() dto: UpdateReviewStatusDto,
  ) {
    try {
      return await this.prisma.review.update({
        where: { id },
        data: { status: dto.status },
        include: {
          product: { select: { nameFa: true, slug: true } },
          user: { select: { name: true, email: true, phone: true } },
        },
      });
    } catch {
      throw new NotFoundException('نظر پیدا نشد');
    }
  }

  /**
   * Set a product's store-wide discount percent. Only the percent is
   * stored; effective prices are derived from it everywhere (public
   * API, orders, JSON-LD) by products/product-rules.ts, so display and
   * charge can never diverge. Setting 0 removes the discount.
   */
  @Patch('products/:id/discount')
  async updateProductDiscount(
    @Param('id') id: string,
    @Body() dto: UpdateProductDiscountDto,
  ) {
    try {
      return await this.prisma.product.update({
        where: { id },
        data: { discountPercent: dto.discountPercent },
        include: { variants: { orderBy: { volumeMl: 'asc' } } },
      });
    } catch {
      throw new NotFoundException('محصول پیدا نشد');
    }
  }

  @Patch('variants/:id')
  async updateVariant(@Param('id') id: string, @Body() dto: UpdateVariantDto) {
    const data: { priceToman?: number | null; stock?: number } = {};
    // undefined = leave unchanged; null = clear price («قیمت به‌زودی»).
    if (dto.priceToman !== undefined) {
      data.priceToman = dto.priceToman;
    }
    if (dto.stock !== undefined) {
      data.stock = dto.stock;
    }
    try {
      return await this.prisma.productVariant.update({
        where: { id },
        data,
      });
    } catch {
      throw new NotFoundException('حجم محصول پیدا نشد');
    }
  }

  /**
   * The manual «ناموجود» switch for a whole product. The public API
   * derives every variant's stockStatus from this flag and order
   * creation rejects the product while it is on — the stored stock
   * counts are left untouched, so unticking restores the exact
   * previous availability.
   */
  @Patch('products/:id/out-of-stock')
  async updateOutOfStock(
    @Param('id') id: string,
    @Body() dto: UpdateOutOfStockDto,
  ) {
    try {
      return await this.prisma.product.update({
        where: { id },
        data: { manualOutOfStock: dto.manualOutOfStock },
        include: { variants: { orderBy: { volumeMl: 'asc' } } },
      });
    } catch {
      throw new NotFoundException('محصول پیدا نشد');
    }
  }

  /**
   * Real visitor analytics from the shop's own pageview beacons:
   * sessions online in the last 5 minutes, and distinct-session
   * visitors + pageviews for today / 7 days / 30 days (Tehran days).
   * Counting starts at this feature's launch — earlier days honestly
   * read zero, because nothing was recorded before the beacon existed.
   */
  @Get('analytics')
  async analyticsSummary() {
    if (!this.analytics) {
      throw new NotFoundException('بخش آمار بازدید در دسترس نیست');
    }
    return this.analytics.summary();
  }

  /**
   * Customer list for the panel: one row per customer (account when
   * present, otherwise phone), with order count and total spent.
   * Cancelled orders are excluded — they are not purchases.
   */
  @Get('customers')
  async customers() {
    const orders = await this.prisma.order.findMany({
      where: { status: { not: OrderStatus.CANCELLED } },
      orderBy: { createdAt: 'desc' },
      select: {
        userId: true,
        customerName: true,
        phone: true,
        customerEmail: true,
        totalToman: true,
        createdAt: true,
      },
    });
    return aggregateCustomers(orders);
  }

  /** All discount codes with their live usage counters. */
  @Get('discount-codes')
  discountCodes() {
    return this.prisma.discountCode.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Create a discount code. `value` means percent for PERCENT codes
   * (1–90, the same ceiling as product discounts) and تومان for FIXED
   * codes (at least ۱۰۰۰, so a typo cannot gift a whole basket). The
   * legacy `percent` column is mirrored so older readers stay correct.
   */
  @Post('discount-codes')
  async createDiscountCode(@Body() dto: CreateDiscountCodeDto) {
    if (dto.type === DiscountCodeType.PERCENT && dto.value > MAX_DISCOUNT_PERCENT) {
      throw new BadRequestException(
        `درصد کد تخفیف نمی‌تواند بیشتر از ${MAX_DISCOUNT_PERCENT} باشد`,
      );
    }
    if (dto.type === DiscountCodeType.FIXED && dto.value < 1000) {
      throw new BadRequestException('مبلغ کد تخفیف ثابت باید دست‌کم ۱٬۰۰۰ تومان باشد');
    }
    let expiresAt: Date | null = null;
    if (dto.expiresAt) {
      expiresAt = new Date(dto.expiresAt);
      if (Number.isNaN(expiresAt.getTime())) {
        throw new BadRequestException('تاریخ انقضای کد تخفیف معتبر نیست');
      }
    }
    const code = dto.code.trim();
    const existing = await this.prisma.discountCode.findUnique({
      where: { code },
    });
    if (existing) {
      throw new BadRequestException('این کد تخفیف قبلاً ساخته شده است');
    }
    return this.prisma.discountCode.create({
      data: {
        code,
        type: dto.type,
        value: dto.value,
        percent: dto.type === DiscountCodeType.PERCENT ? dto.value : 0,
        minOrderToman: dto.minOrderToman ?? null,
        maxUses: dto.maxUses ?? null,
        expiresAt,
      },
    });
  }

  /** Activate/deactivate a code without losing its usage history. */
  @Patch('discount-codes/:id')
  async updateDiscountCode(
    @Param('id') id: string,
    @Body() dto: UpdateDiscountCodeDto,
  ) {
    try {
      return await this.prisma.discountCode.update({
        where: { id },
        data: { isActive: dto.isActive },
      });
    } catch {
      throw new NotFoundException('کد تخفیف پیدا نشد');
    }
  }

  @Delete('discount-codes/:id')
  async deleteDiscountCode(@Param('id') id: string) {
    try {
      await this.prisma.discountCode.delete({ where: { id } });
      return { deleted: true };
    } catch {
      throw new NotFoundException('کد تخفیف پیدا نشد');
    }
  }
}
