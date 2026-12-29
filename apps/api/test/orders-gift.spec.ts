import { BadRequestException } from '@nestjs/common';
import { CreateOrderDto } from '../src/orders/orders.dto';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Gift pack: the pack is chosen per item on the product page, and the
 * order's gift flag is DERIVED from the items (any GIFT line makes the
 * order a gift) — a client-sent isGift is never trusted. A gift order
 * ships to its recipient (packed without invoice/prices), so the
 * recipient fields are required and stored on the order; a non-gift
 * order must store no gift data at all. The owner-notification email
 * (persisted via the outbox in the same transaction) must carry the
 * gift block and mark the gift lines — and for an anonymous gift it
 * must present the sender only as «ناشناس».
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
  items: [{ variantId: 'variant-1', quantity: 1, packType: 'GIFT' }],
  giftRecipientName: 'گیرنده تست',
  giftRecipientPhone: '09351234567',
  giftRecipientCity: 'شیراز',
  giftRecipientAddress: 'آدرس گیرنده',
  giftMessage: 'تولدت مبارک!',
};

/** The item lines the service asked Prisma to create for an order. */
function createdItems(created: Record<string, unknown>[]) {
  const items = created[0].items as { create: Record<string, unknown>[] };
  return items.create;
}

describe('gift pack orders', () => {
  it('stores a valid gift order with its recipient fields', async () => {
    const { service, created, outboxRows } = giftHarness();
    const order = (await service.create(giftDto)) as unknown as Record<string, unknown>;
    expect(created).toHaveLength(1);
    expect(order.isGift).toBe(true);
    // The line's pack choice is persisted on the order item.
    expect(createdItems(created)).toEqual([
      expect.objectContaining({ variantId: 'variant-1', packType: 'GIFT' }),
    ]);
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

  it('rejects a gift item order that is missing recipient fields', async () => {
    const { service, created } = giftHarness();
    await expect(
      service.create({
        ...baseDto,
        items: [{ variantId: 'variant-1', quantity: 1, packType: 'GIFT' }],
        giftRecipientName: 'گیرنده تست',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(created).toHaveLength(0);
  });

  it('rejects a gift item order with a malformed recipient phone', async () => {
    const { service, created } = giftHarness();
    await expect(
      service.create({ ...giftDto, giftRecipientPhone: '12345' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(created).toHaveLength(0);
  });

  it('leaves a regular-only order completely unaffected by gift fields', async () => {
    const { service, created, outboxRows } = giftHarness();
    const order = (await service.create({
      ...baseDto,
      // Even if a client sends gift fields — or a legacy isGift flag —
      // they are ignored: only item pack types decide.
      isGift: true,
      giftRecipientName: 'نباید ذخیره شود',
      giftMessage: 'نباید ذخیره شود',
    })) as unknown as Record<string, unknown>;
    expect(created).toHaveLength(1);
    expect(order.isGift).toBe(false);
    // Items without an explicit pack are stored as REGULAR.
    expect(createdItems(created)).toEqual([
      expect.objectContaining({ variantId: 'variant-1', packType: 'REGULAR' }),
    ]);
    expect(order.giftRecipientName).toBeNull();
    expect(order.giftRecipientPhone).toBeNull();
    expect(order.giftRecipientCity).toBeNull();
    expect(order.giftRecipientAddress).toBeNull();
    expect(order.giftMessage).toBeNull();
    expect(outboxRows[0].text).not.toContain('این سفارش هدیه است');
  });

  it('derives a gift order from a mixed cart and stores both pack lines', async () => {
    const { service, created, outboxRows } = giftHarness();
    const order = (await service.create({
      ...giftDto,
      // The same variant in both packs stays two separate lines.
      items: [
        { variantId: 'variant-1', quantity: 1, packType: 'GIFT' },
        { variantId: 'variant-1', quantity: 2, packType: 'REGULAR' },
      ],
    })) as unknown as Record<string, unknown>;
    expect(created).toHaveLength(1);
    expect(order.isGift).toBe(true);
    expect(order.giftRecipientName).toBe('گیرنده تست');
    expect(createdItems(created)).toEqual([
      expect.objectContaining({ packType: 'GIFT', quantity: 1 }),
      expect.objectContaining({ packType: 'REGULAR', quantity: 2 }),
    ]);
    // The email keeps the order-level gift block and marks the gift line.
    expect(outboxRows[0].text).toContain('این سفارش هدیه است');
    expect(outboxRows[0].text).toContain('🎁 پک کادویی');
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
