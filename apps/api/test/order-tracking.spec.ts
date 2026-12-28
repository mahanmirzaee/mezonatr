import { NotFoundException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Order tracking: the lookup must succeed only when order number,
 * email AND tracking code all match the same order, and every
 * mismatch must produce the same generic 404.
 */
const STORED_ORDER = {
  id: 'order-1',
  orderNumber: 'MZ-123456',
  trackingCode: 'AB3DEF7GHJKM',
  customerEmail: 'customer@example.com',
  status: OrderStatus.SHIPPED,
  createdAt: new Date('2026-12-28T10:00:00.000Z'),
  totalToman: 2_500_000,
  giftAtomizer: false,
  items: [
    {
      quantity: 1,
      variant: { volumeMl: 100, product: { nameFa: 'عطر تست' } },
    },
  ],
};

function serviceWithOrder(order: unknown) {
  const prisma = {
    order: {
      findUnique: jest.fn(async ({ where }: { where: { orderNumber: string } }) =>
        order && where.orderNumber === (order as typeof STORED_ORDER).orderNumber
          ? order
          : null,
      ),
    },
  };
  return new OrdersService(prisma as unknown as PrismaService);
}

const goodLookup = {
  orderNumber: 'MZ-123456',
  email: 'customer@example.com',
  trackingCode: 'AB3DEF7GHJKM',
};

describe('order tracking (POST /orders/track service)', () => {
  it('returns the order when all three fields match exactly', async () => {
    const service = serviceWithOrder(STORED_ORDER);
    const result = await service.track(goodLookup);
    expect(result.orderNumber).toBe('MZ-123456');
    expect(result.status).toBe(OrderStatus.SHIPPED);
    expect(result.totalToman).toBe(2_500_000);
    expect(result.items).toEqual([
      { nameFa: 'عطر تست', volumeMl: 100, quantity: 1 },
    ]);
  });

  it('matches the email case-insensitively and trims the code', async () => {
    const service = serviceWithOrder(STORED_ORDER);
    const result = await service.track({
      orderNumber: ' mz-123456 ',
      email: '  Customer@Example.COM ',
      trackingCode: ' ab3def7ghjkm ',
    });
    expect(result.orderNumber).toBe('MZ-123456');
  });

  it('answers the generic 404 for a wrong order number', async () => {
    const service = serviceWithOrder(STORED_ORDER);
    await expect(
      service.track({ ...goodLookup, orderNumber: 'MZ-999999' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('answers the generic 404 for a wrong email', async () => {
    const service = serviceWithOrder(STORED_ORDER);
    await expect(
      service.track({ ...goodLookup, email: 'someone-else@example.com' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('answers the generic 404 for a wrong tracking code', async () => {
    const service = serviceWithOrder(STORED_ORDER);
    await expect(
      service.track({ ...goodLookup, trackingCode: 'ZZZZZZZZZZZZ' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('passes a CANCELLED status through untouched', async () => {
    const service = serviceWithOrder({
      ...STORED_ORDER,
      status: OrderStatus.CANCELLED,
    });
    const result = await service.track(goodLookup);
    expect(result.status).toBe(OrderStatus.CANCELLED);
  });
});
