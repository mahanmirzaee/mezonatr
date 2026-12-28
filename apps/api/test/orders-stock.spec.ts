import { BadRequestException } from '@nestjs/common';
import { CreateOrderDto } from '../src/orders/orders.dto';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stock-safety tests for the review fix: duplicate cart lines are merged,
 * and the in-transaction decrement is conditional, so simultaneous
 * checkouts cannot oversell. The fake below simulates a real conditional
 * UPDATE: it only decrements while the CURRENT stock covers the quantity.
 */
function serviceWithStock(initialStock: number, onRead?: () => void) {
  const db = {
    stock: initialStock,
    priceToman: 1_000_000,
    product: { isActive: true, nameFa: 'عطر تست' },
  };
  const created: Record<string, unknown>[] = [];
  const prisma = {
    productVariant: {
      findMany: jest.fn(async () => {
        const snapshot = [{ id: 'variant-1', ...db }];
        onRead?.();
        return snapshot;
      }),
    },
    discountCode: { findUnique: jest.fn() },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        productVariant: {
          updateMany: jest.fn(
            async ({
              where,
              data,
            }: {
              where: { id: string; stock: { gte: number } };
              data: { stock: { decrement: number } };
            }) => {
              if (db.stock >= where.stock.gte) {
                db.stock -= data.stock.decrement;
                return { count: 1 };
              }
              return { count: 0 };
            },
          ),
        },
        emailOutbox: { create: jest.fn(async ({ data }: { data: unknown }) => data) },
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

describe('stock safety (review fix)', () => {
  it('merges duplicate lines for the same variant into one order line', async () => {
    const { service, db, created } = serviceWithStock(5);
    const order = (await service.create({
      ...baseDto,
      items: [
        { variantId: 'variant-1', quantity: 3 },
        { variantId: 'variant-1', quantity: 2 },
      ],
    })) as unknown as { items: { create: { quantity: number }[] } };
    expect(db.stock).toBe(0);
    expect(created).toHaveLength(1);
    expect(order.items.create).toHaveLength(1);
    expect(order.items.create[0].quantity).toBe(5);
  });

  it('rejects merged duplicates whose total exceeds stock', async () => {
    const { service, db } = serviceWithStock(4);
    await expect(
      service.create({
        ...baseDto,
        items: [
          { variantId: 'variant-1', quantity: 3 },
          { variantId: 'variant-1', quantity: 2 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(db.stock).toBe(4);
  });

  it('rejects when a simultaneous checkout took the stock after the read', async () => {
    // The read sees 5 in stock; before the transaction runs, another
    // checkout drops the real stock to 3. The conditional decrement must
    // refuse instead of driving the stock negative.
    const { service, db, created } = serviceWithStock(5, () => {
      db.stock = 3;
    });
    await expect(
      service.create({ ...baseDto, items: [{ variantId: 'variant-1', quantity: 5 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(db.stock).toBe(3);
    expect(created).toHaveLength(0);
  });
});
