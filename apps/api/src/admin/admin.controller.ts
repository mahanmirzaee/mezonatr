import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { OrderStatus, ReviewStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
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

/**
 * Admin endpoints for prices, stock and orders. The admin panel in the
 * web app (apps/web/app/admin) is built on these; the guard is real and
 * the role is checked against the database.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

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
}
