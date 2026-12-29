import { BadRequestException } from '@nestjs/common';
import { CreateOrderDto } from '../src/orders/orders.dto';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Gift pack: a gift order ships to its recipient (packed without
 * invoice/prices), so the recipient fields are required and stored on
 * the order; a non-gift order must store no gift data at all. The
 * owner-notification email (persisted via the outbox in the same
 * transaction) must carry the gift block — and for an anonymous gift
 * it must present the sender only as «ناشناس».
 */
function giftHarness() {
  const created: Record<string, unknown>[] = [];
  const outboxRows: { subject: string; text: string }[] = [];
  const db = {
    stock: 10,
    priceToman: 1_000_000,
    product: { isActive: true, nameFa: 'عطر تست' },
  };
  const prisma = {
    productVariant: {
      findMany: jest.fn(async () => [{ id: 'variant-1', ...db }]),
    },
    discountCode: { findUnique: jest.fn() },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        productVariant: {
          updateMany: jest.fn(async () => ({ count: 1 })),
        },
        emailOutbox: {
          create: jest.fn(async ({ data }: { data: { subject: string; text: string } }) => {
            outboxRows.push(data);
            return data;
          }),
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
    created,
    outboxRows,
  };
}

const baseDto: CreateOrderDto = {
  customerName: 'خریدار تست',
  phone: '09123456789',
  city: 'تهران',
  address: 'آدرس خریدار',
  items: [{ variantId: 'variant-1', quantity: 1 }],
};

const giftDto: CreateOrderDto = {
  ...baseDto,
  isGift: true,
  giftRecipientName: 'گیرنده تست',
  giftRecipientPhone: '09351234567',
  giftRecipientCity: 'شیراز',
  giftRecipientAddress: 'آدرس گیرنده',
  giftMessage: 'تولدت مبارک!',
};

describe('gift pack orders', () => {
  it('stores a valid gift order with its recipient fields', async () => {
    const { service, created, outboxRows } = giftHarness();
    const order = (await service.create(giftDto)) as unknown as Record<string, unknown>;
    expect(created).toHaveLength(1);
    expect(order.isGift).toBe(true);
    expect(order.giftRecipientName).toBe('گیرنده تست');
    expect(order.giftRecipientPhone).toBe('09351234567');
    expect(order.giftRecipientCity).toBe('شیراز');
    expect(order.giftRecipientAddress).toBe('آدرس گیرنده');
    expect(order.giftMessage).toBe('تولدت مبارک!');
    // Sender name shown by default when the flag is omitted.
    expect(order.giftShowSenderName).toBe(true);
    // The notification email carries the gift block for packing.
    expect(outboxRows).toHaveLength(1);
    expect(outboxRows[0].text).toContain('این سفارش هدیه است');
    expect(outboxRows[0].text).toContain('گیرنده تست');
    expect(outboxRows[0].text).toContain('تولدت مبارک!');
    expect(outboxRows[0].text).toContain('فرستنده روی کارت: خریدار تست');
  });

  it('rejects a gift order that is missing recipient fields', async () => {
    const { service, created } = giftHarness();
    await expect(
      service.create({ ...baseDto, isGift: true, giftRecipientName: 'گیرنده تست' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(created).toHaveLength(0);
  });

  it('rejects a gift order with a malformed recipient phone', async () => {
    const { service, created } = giftHarness();
    await expect(
      service.create({ ...giftDto, giftRecipientPhone: '12345' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(created).toHaveLength(0);
  });

  it('leaves a non-gift order completely unaffected by gift fields', async () => {
    const { service, created, outboxRows } = giftHarness();
    const order = (await service.create({
      ...baseDto,
      // Even if a client sends gift fields without the flag, they are ignored.
      giftRecipientName: 'نباید ذخیره شود',
      giftMessage: 'نباید ذخیره شود',
    })) as unknown as Record<string, unknown>;
    expect(created).toHaveLength(1);
    expect(order.isGift).toBe(false);
    expect(order.giftRecipientName).toBeNull();
    expect(order.giftRecipientPhone).toBeNull();
    expect(order.giftRecipientCity).toBeNull();
    expect(order.giftRecipientAddress).toBeNull();
    expect(order.giftMessage).toBeNull();
    expect(outboxRows[0].text).not.toContain('این سفارش هدیه است');
  });

  it('stores an anonymous gift with giftShowSenderName=false', async () => {
    const { service, created, outboxRows } = giftHarness();
    const order = (await service.create({
      ...giftDto,
      giftShowSenderName: false,
    })) as unknown as Record<string, unknown>;
    expect(created).toHaveLength(1);
    expect(order.isGift).toBe(true);
    expect(order.giftShowSenderName).toBe(false);
    // The packing instructions present the sender only as anonymous —
    // never as the card sender — so the name stays off the card/parcel.
    expect(outboxRows[0].text).toContain('فرستنده روی کارت: ناشناس');
    expect(outboxRows[0].text).not.toContain('فرستنده روی کارت: خریدار تست');
  });
});
