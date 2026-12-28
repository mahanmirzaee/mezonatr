import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AdminController } from '../src/admin/admin.controller';
import { cookieValue, JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { trustProxySetting } from '../src/main';
import {
  LOW_STOCK_THRESHOLD,
  sortByNewOrder,
  stockStatus,
  toPublicProduct,
} from '../src/products/products.service';
import { PrismaService } from '../src/prisma/prisma.service';

/** Second review round: clean 401/404, stock privacy, newest order, proxy. */
describe('malformed cookie reads as no session (401, not 500)', () => {
  it('cookieValue survives bad percent-encoding', () => {
    const req = {
      headers: { cookie: 'mezonatr_session=%E0%A4%A; other=1' },
    } as unknown as Request;
    expect(cookieValue(req, 'mezonatr_session')).toBeUndefined();
  });

  it('guard rejects a malformed-cookie request with 401', async () => {
    const guard = new JwtAuthGuard({
      verifyAsync: jest.fn(async () => {
        throw new Error('bad token');
      }),
    } as never);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { cookie: 'mezonatr_session=%E0%A4%A' },
        }),
      }),
    } as never;
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('unknown admin ids answer 404', () => {
  it('unknown order status update is 404', async () => {
    const prisma = {
      order: { findUnique: jest.fn(async () => null) },
    };
    const controller = new AdminController(prisma as unknown as PrismaService);
    await expect(
      controller.updateOrderStatus('missing', { status: 'CANCELLED' as never }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('unknown variant update is 404', async () => {
    const prisma = {
      productVariant: {
        update: jest.fn(async () => {
          throw new Error('record not found');
        }),
      },
    };
    const controller = new AdminController(prisma as unknown as PrismaService);
    await expect(
      controller.updateVariant('missing', { stock: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('admin orders pagination and search', () => {
  it('returns page metadata and passes search/status to the query', async () => {
    const findMany = jest.fn(async (_args: unknown) => [{ id: 'order-1' }]);
    const count = jest.fn(async () => 45);
    const prisma = { order: { findMany, count } };
    const controller = new AdminController(prisma as unknown as PrismaService);

    const result = await controller.orders('2', '20', 'علی', 'PENDING');
    expect(result.total).toBe(45);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(20);
    expect(result.totalPages).toBe(3);
    const args = findMany.mock.calls[0][0] as unknown as {
      skip: number;
      take: number;
      where: { status: string; OR: unknown[] };
    };
    expect(args.skip).toBe(20);
    expect(args.take).toBe(20);
    expect(args.where.status).toBe('PENDING');
    expect(args.where.OR).toHaveLength(4);
  });
});

describe('public stock privacy', () => {
  it('status thresholds: 0 gone, low at the threshold, else in stock', () => {
    expect(stockStatus(0)).toBe('OUT_OF_STOCK');
    expect(stockStatus(LOW_STOCK_THRESHOLD)).toBe('LOW_STOCK');
    expect(stockStatus(LOW_STOCK_THRESHOLD + 1)).toBe('IN_STOCK');
  });

  it('public product carries no exact stock count', () => {
    const product = toPublicProduct({
      slug: 'x',
      variants: [{ id: 'v1', volumeMl: 50, priceToman: 100, stock: 7 }],
    });
    expect(product.variants[0]).not.toHaveProperty('stock');
    expect(product.variants[0].stockStatus).toBe('IN_STOCK');
    expect(product.variants[0].inStock).toBe(true);
    expect(JSON.stringify(product)).not.toContain('"stock":7');
  });
});

describe('deterministic newest order', () => {
  it('explicit newOrder wins over incoming (seed) order', () => {
    const sorted = sortByNewOrder([
      { slug: 'yara', newOrder: 6 },
      { slug: 'sauvage', newOrder: 1 },
      { slug: 'other', newOrder: null },
      { slug: 'angels', newOrder: 2 },
    ]);
    expect(sorted.map((p) => p.slug)).toEqual([
      'sauvage',
      'angels',
      'yara',
      'other',
    ]);
  });
});

describe('trust proxy only when explicitly enabled', () => {
  it('defaults off and parses explicit values', () => {
    expect(trustProxySetting({})).toBe(false);
    expect(trustProxySetting({ TRUST_PROXY: 'false' })).toBe(false);
    expect(trustProxySetting({ TRUST_PROXY: 'true' })).toBe(true);
    expect(trustProxySetting({ TRUST_PROXY: '1' })).toBe(1);
    expect(trustProxySetting({ TRUST_PROXY: 'banana' })).toBe(false);
  });
});
