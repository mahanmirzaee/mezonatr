import { BadRequestException } from '@nestjs/common';
import { CreateOrderDto } from '../src/orders/orders.dto';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';

function serviceWithVariant(variant: Record<string, unknown>) {
  const prisma = {
    productVariant: { findMany: jest.fn().mockResolvedValue([variant]) },
    discountCode: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  return { service: new OrdersService(prisma as unknown as PrismaService), prisma };
}

const dto: CreateOrderDto = {
  customerName: 'مشتری تست',
  phone: '09123456789',
  city: 'تهران',
  address: 'آدرس تست',
  items: [{ variantId: 'variant-1', quantity: 1 }],
};

describe('ordering an unpriced («قیمت به‌زودی») variant', () => {
  it('rejects with BadRequestException and never opens a transaction', async () => {
    const { service, prisma } = serviceWithVariant({
      id: 'variant-1',
      priceToman: null,
      stock: 10,
      product: { isActive: true, nameFa: 'کرید اونتوس' },
    });

    await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create(dto)).rejects.toThrow('قابل سفارش نیست');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('still rejects an unpriced variant even with plenty of stock', async () => {
    const { service } = serviceWithVariant({
      id: 'variant-1',
      priceToman: null,
      stock: 999,
      product: { isActive: true, nameFa: 'عطر تست' },
    });

    await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ordering priced variants', () => {
  it('succeeds with server-side total and atomizer gift at 2 perfumes', async () => {
    const variants = [
      { id: 'variant-1', priceToman: 3199000, stock: 10, product: { isActive: true, nameFa: 'آمواج اینترلود' } },
      { id: 'variant-2', priceToman: 3200000, stock: 10, product: { isActive: true, nameFa: 'گوچی بلوم' } },
    ];
    const created: Record<string, unknown>[] = [];
    const prisma = {
      productVariant: { findMany: jest.fn().mockResolvedValue(variants) },
      discountCode: { findUnique: jest.fn() },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          productVariant: {
            update: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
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
    const service = new OrdersService(prisma as unknown as PrismaService);
    const order = (await service.create({
      ...dto,
      items: [
        { variantId: 'variant-1', quantity: 1 },
        { variantId: 'variant-2', quantity: 1 },
      ],
    })) as unknown as Record<string, unknown>;
    expect(order.subtotalToman).toBe(6399000);
    expect(order.totalToman).toBe(6399000);
    expect(order.giftAtomizer).toBe(true);
    expect(created).toHaveLength(1);
  });
});
