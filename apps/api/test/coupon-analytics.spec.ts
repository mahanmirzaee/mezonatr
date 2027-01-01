import { BadRequestException } from '@nestjs/common';
import { validate } from 'class-validator';
import {
  aggregateCustomers,
  CreateDiscountCodeDto,
} from '../src/admin/admin.controller';
import { AnalyticsService } from '../src/analytics/analytics.service';
import {
  calculateTotals,
  codePercent,
  couponDiscountToman,
  couponProblem,
  type DiscountCodeLike,
} from '../src/orders/order-rules';
import { CreateOrderDto } from '../src/orders/orders.dto';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { toPublicProduct } from '../src/products/products.service';

const percentCode: DiscountCodeLike = {
  code: 'OFF10',
  type: 'PERCENT',
  value: 10,
  percent: 10,
  isActive: true,
  expiresAt: null,
  minOrderToman: null,
  maxUses: null,
  usedCount: 0,
};

const fixedCode: DiscountCodeLike = {
  code: 'FIX500',
  type: 'FIXED',
  value: 500_000,
  percent: 0,
  isActive: true,
  expiresAt: null,
  minOrderToman: null,
  maxUses: null,
  usedCount: 0,
};

describe('codePercent', () => {
  it('reads PERCENT codes from value, clamps to 90, and zeroes FIXED codes', () => {
    expect(codePercent(percentCode)).toBe(10);
    expect(codePercent({ ...percentCode, value: 95 })).toBe(90);
    expect(codePercent(fixedCode)).toBe(0);
  });

  it('falls back to the legacy percent column when value was never backfilled', () => {
    expect(codePercent({ ...percentCode, value: 0, percent: 25 })).toBe(25);
    expect(codePercent({ code: 'OLD', percent: 15, isActive: true })).toBe(15);
  });
});

describe('couponDiscountToman', () => {
  it('computes percent discounts with floor, like order totals', () => {
    expect(couponDiscountToman(percentCode, 1_550_000)).toBe(155_000);
    expect(couponDiscountToman(percentCode, 999)).toBe(99);
  });

  it('applies fixed amounts and never exceeds the subtotal', () => {
    expect(couponDiscountToman(fixedCode, 2_000_000)).toBe(500_000);
    expect(couponDiscountToman(fixedCode, 300_000)).toBe(300_000);
    expect(couponDiscountToman(fixedCode, 0)).toBe(0);
  });
});

describe('couponProblem', () => {
  const now = new Date('2027-01-01T12:00:00Z');

  it('accepts a healthy code', () => {
    expect(couponProblem(percentCode, 100_000, now)).toBeNull();
  });

  it('gives one generic answer for missing and inactive codes', () => {
    expect(couponProblem(null, 100_000, now)).toBe('کد تخفیف معتبر نیست');
    expect(couponProblem({ ...percentCode, isActive: false }, 100_000, now)).toBe(
      'کد تخفیف معتبر نیست',
    );
  });

  it('rejects expired codes', () => {
    const expired = { ...percentCode, expiresAt: new Date('2026-12-31T00:00:00Z') };
    expect(couponProblem(expired, 100_000, now)).toContain('تمام شده');
  });

  it('rejects codes at their usage cap, allows one below it', () => {
    expect(
      couponProblem({ ...percentCode, maxUses: 3, usedCount: 3 }, 100_000, now),
    ).toContain('سقف استفاده');
    expect(
      couponProblem({ ...percentCode, maxUses: 3, usedCount: 2 }, 100_000, now),
    ).toBeNull();
  });

  it('rejects baskets under the minimum order', () => {
    const gated = { ...percentCode, minOrderToman: 1_000_000 };
    expect(couponProblem(gated, 999_999, now)).toContain('بالای');
    expect(couponProblem(gated, 1_000_000, now)).toBeNull();
  });
});

describe('calculateTotals with a fixed discount', () => {
  it('subtracts the fixed amount and never goes negative', () => {
    const lines = [{ quantity: 1, unitPriceToman: 400_000 }];
    expect(calculateTotals(lines, 0, 500_000)).toMatchObject({
      subtotalToman: 400_000,
      discountToman: 400_000,
      totalToman: 0,
    });
    expect(calculateTotals(lines, 0, 150_000).totalToman).toBe(250_000);
  });
});

/** OrdersService over a one-variant catalog plus a code table. */
function ordersHarness(codeRow: Record<string, unknown> | null) {
  const db = { stock: 5, usedCount: 0, maxUses: null as number | null };
  const created: Record<string, unknown>[] = [];
  const variant = {
    id: 'variant-1',
    priceToman: 1_000_000,
    stock: db.stock,
    product: {
      isActive: true,
      nameFa: 'عطر تست',
      discountPercent: 0,
      manualOutOfStock: false,
    },
  };
  const prisma = {
    productVariant: {
      findMany: jest.fn(async () => [variant]),
    },
    discountCode: {
      findUnique: jest.fn(async () =>
        codeRow ? { ...codeRow, usedCount: db.usedCount, maxUses: db.maxUses } : null,
      ),
    },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        discountCode: {
          updateMany: jest.fn(
            async ({
              where,
            }: {
              where: { usedCount?: { lt: number } };
            }) => {
              if (where.usedCount && db.usedCount >= where.usedCount.lt) {
                return { count: 0 };
              }
              db.usedCount += 1;
              return { count: 1 };
            },
          ),
        },
        productVariant: {
          updateMany: jest.fn(async () => ({ count: 1 })),
        },
        emailOutbox: {
          create: jest.fn(async ({ data }: { data: unknown }) => data),
        },
        order: {
          create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
            created.push(data);
            return { id: 'order-1', ...data };
          }),
        },
      }),
    ),
  };
  return {
    service: new OrdersService(prisma as unknown as PrismaService),
    db,
    created,
  };
}

const baseDto: CreateOrderDto = {
  customerName: 'مشتری تست',
  phone: '09123456789',
  city: 'تهران',
  address: 'آدرس تست',
  items: [{ variantId: 'variant-1', quantity: 1 }],
};

describe('OrdersService.validateCoupon', () => {
  it('previews a percent code against the reported subtotal', async () => {
    const { service } = ordersHarness({ ...percentCode });
    await expect(service.validateCoupon(' OFF10 ', 2_000_000)).resolves.toMatchObject({
      code: 'OFF10',
      type: 'PERCENT',
      discountToman: 200_000,
    });
  });

  it('rejects unknown codes with the generic message', async () => {
    const { service } = ordersHarness(null);
    await expect(service.validateCoupon('NOPE', 100_000)).rejects.toThrow(
      'کد تخفیف معتبر نیست',
    );
  });
});

describe('OrdersService.create with discount codes', () => {
  it('applies a FIXED code and consumes exactly one use', async () => {
    const { service, db, created } = ordersHarness({ ...fixedCode });
    await service.create({ ...baseDto, discountCode: 'FIX500' });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      subtotalToman: 1_000_000,
      discountToman: 500_000,
      totalToman: 500_000,
      discountCode: 'FIX500',
    });
    expect(db.usedCount).toBe(1);
  });

  it('rejects a code whose cap was reached between validation and checkout', async () => {
    const { service, db, created } = ordersHarness({ ...percentCode });
    db.maxUses = 1;
    db.usedCount = 1; // the last use is already gone at read time
    await expect(
      service.create({ ...baseDto, discountCode: 'OFF10' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(created).toHaveLength(0);
  });

  it('applies a PERCENT code on top of server-side prices', async () => {
    const { service, created } = ordersHarness({ ...percentCode });
    await service.create({ ...baseDto, discountCode: 'OFF10' });
    expect(created[0]).toMatchObject({
      discountToman: 100_000,
      totalToman: 900_000,
    });
  });
});

describe('manual out-of-stock', () => {
  it('order creation rejects a manually flagged product even with stock', async () => {
    const prisma = {
      productVariant: {
        findMany: jest.fn(async () => [
          {
            id: 'variant-1',
            priceToman: 1_000_000,
            stock: 9,
            product: {
              isActive: true,
              nameFa: 'عطر تست',
              discountPercent: 0,
              manualOutOfStock: true,
            },
          },
        ]),
      },
      discountCode: { findUnique: jest.fn() },
      $transaction: jest.fn(),
    };
    const service = new OrdersService(prisma as unknown as PrismaService);
    await expect(service.create(baseDto)).rejects.toThrow('ناموجود');
  });

  type PublicView = {
    manualOutOfStock: boolean;
    variants: Array<{ stockStatus: string; inStock: boolean }>;
  };

  it('toPublicProduct forces every variant OUT_OF_STOCK when flagged', () => {
    const product = {
      slug: 'sample',
      manualOutOfStock: true,
      variants: [
        { id: 'v1', stock: 9 },
        { id: 'v2', stock: 0 },
      ],
    };
    const result = toPublicProduct(product) as unknown as PublicView;
    expect(result.manualOutOfStock).toBe(true);
    expect(result.variants.map((v) => v.stockStatus)).toEqual([
      'OUT_OF_STOCK',
      'OUT_OF_STOCK',
    ]);
    expect(result.variants.every((v) => v.inStock === false)).toBe(true);
  });

  it('toPublicProduct keeps the stock-derived states when not flagged', () => {
    const product = {
      slug: 'sample',
      variants: [
        { id: 'v1', stock: 9 },
        { id: 'v2', stock: 2 },
        { id: 'v3', stock: 0 },
      ],
    };
    const result = toPublicProduct(product) as unknown as PublicView;
    expect(result.manualOutOfStock).toBe(false);
    expect(result.variants.map((v) => v.stockStatus)).toEqual([
      'IN_STOCK',
      'LOW_STOCK',
      'OUT_OF_STOCK',
    ]);
  });
});

describe('aggregateCustomers', () => {
  const at = (iso: string) => new Date(iso);
  it('groups by account, then phone, summing spend and counting orders', () => {
    const rows = [
      { userId: 'u1', customerName: 'الف', phone: '09120000001', customerEmail: 'a@x.ir', totalToman: 300, createdAt: at('2027-01-02T10:00:00Z') },
      { userId: null, customerName: 'ب', phone: '09120000002', customerEmail: null, totalToman: 900, createdAt: at('2027-01-02T09:00:00Z') },
      { userId: 'u1', customerName: 'الف', phone: '09120000001', customerEmail: 'a@x.ir', totalToman: 200, createdAt: at('2027-01-01T10:00:00Z') },
      { userId: null, customerName: 'ب', phone: '09120000002', customerEmail: null, totalToman: 100, createdAt: at('2027-01-01T09:00:00Z') },
    ];
    const result = aggregateCustomers(rows);
    expect(result).toHaveLength(2);
    // Sorted by total spent desc: ب (1000) before الف (500).
    expect(result[0]).toMatchObject({ name: 'ب', ordersCount: 2, totalSpentToman: 1000 });
    expect(result[1]).toMatchObject({ name: 'الف', ordersCount: 2, totalSpentToman: 500 });
    // Newest row supplies the last-order date.
    expect(result[1].lastOrderAt.toISOString()).toBe('2027-01-02T10:00:00.000Z');
  });
});

describe('CreateDiscountCodeDto validation', () => {
  async function errorsFor(patch: Partial<CreateDiscountCodeDto>) {
    const dto = new CreateDiscountCodeDto();
    Object.assign(dto, {
      code: 'OFF10',
      type: 'PERCENT',
      value: 10,
      ...patch,
    });
    const errors = await validate(dto);
    return errors.flatMap((error) => Object.values(error.constraints ?? {}));
  }

  it('accepts a well-formed percent code', async () => {
    expect(await errorsFor({})).toEqual([]);
  });

  it('rejects Persian or spaced codes customers cannot retype', async () => {
    expect((await errorsFor({ code: 'تخفیف' })).length).toBeGreaterThan(0);
    expect((await errorsFor({ code: 'OF F' })).length).toBeGreaterThan(0);
    expect((await errorsFor({ code: 'AB' })).length).toBeGreaterThan(0);
  });

  it('rejects non-positive values and caps', async () => {
    expect((await errorsFor({ value: 0 })).length).toBeGreaterThan(0);
    expect((await errorsFor({ maxUses: 0 })).length).toBeGreaterThan(0);
  });
});

describe('AnalyticsService.summary', () => {
  it('counts distinct sessions per Tehran window and online in the last 5 minutes', async () => {
    // Fixed "now": 2027-01-10 12:00 Tehran (08:30 UTC) — midday, so the
    // windows are unambiguous.
    const now = new Date('2027-01-10T08:30:00Z');
    const mins = (m: number) => new Date(now.getTime() - m * 60_000);
    const rows = [
      { sessionId: 's1', createdAt: mins(1) },
      { sessionId: 's2', createdAt: mins(2) },
      { sessionId: 's1', createdAt: mins(3) },
      { sessionId: 's3', createdAt: mins(30) },
      { sessionId: 's4', createdAt: mins(3 * 24 * 60) },
      { sessionId: 's5', createdAt: mins(20 * 24 * 60) },
    ];
    const inWindow = (gte: Date) => rows.filter((r) => r.createdAt >= gte);
    const prisma = {
      pageView: {
        count: jest.fn(async ({ where }: { where: { createdAt: { gte: Date } } }) =>
          inWindow(where.createdAt.gte).length,
        ),
        findMany: jest.fn(
          async ({ where }: { where: { createdAt: { gte: Date } } }) => {
            const seen = new Set<string>();
            return inWindow(where.createdAt.gte).filter((r) =>
              seen.has(r.sessionId) ? false : (seen.add(r.sessionId), true),
            );
          },
        ),
      },
    };
    const service = new AnalyticsService(prisma as unknown as PrismaService);
    const summary = await service.summary(now);
    expect(summary.onlineNow).toBe(2);
    expect(summary.today).toEqual({ visitors: 3, pageviews: 4 });
    expect(summary.last7Days).toEqual({ visitors: 4, pageviews: 5 });
    expect(summary.last30Days).toEqual({ visitors: 5, pageviews: 6 });
  });
});
