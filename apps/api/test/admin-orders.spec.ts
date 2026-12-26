import { OrderStatus } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AdminController,
  isTransitionAllowed,
  UpdateVariantDto,
} from '../src/admin/admin.controller';

/** Minimal in-memory Prisma stand-in for admin order/variant behaviour. */
function fakePrisma() {
  const state = {
    order: {
      id: 'order-1',
      status: OrderStatus.CONFIRMED as OrderStatus,
      items: [
        { id: 'i1', variantId: 'v1', quantity: 2 },
        { id: 'i2', variantId: 'v2', quantity: 1 },
      ],
    },
    stock: new Map<string, number>([
      ['v1', 8],
      ['v2', 9],
    ]),
    variant: { id: 'v1', priceToman: 3_199_000 as number | null, stock: 8 },
  };
  const tx = {
    order: {
      updateMany: async ({ where, data }: any) => {
        if (state.order.status !== where.status) return { count: 0 };
        state.order.status = data.status;
        return { count: 1 };
      },
      findUniqueOrThrow: async () => state.order,
    },
    productVariant: {
      update: async ({ where, data }: any) => {
        if (data.stock?.increment) {
          state.stock.set(where.id, (state.stock.get(where.id) ?? 0) + data.stock.increment);
        }
        return state.variant;
      },
    },
  };
  const prisma: any = {
    order: {
      findUnique: async () => state.order,
    },
    productVariant: {
      update: async ({ data }: any) => {
        Object.assign(state.variant, data);
        return state.variant;
      },
    },
    $transaction: async (fn: any) => fn(tx),
  };
  return { prisma, state };
}

describe('admin order status transitions', () => {
  it('allows the normal forward path and pre-shipment cancel only', () => {
    expect(isTransitionAllowed(OrderStatus.PENDING, OrderStatus.CONFIRMED)).toBe(true);
    expect(isTransitionAllowed(OrderStatus.CONFIRMED, OrderStatus.CANCELLED)).toBe(true);
    expect(isTransitionAllowed(OrderStatus.SHIPPED, OrderStatus.CANCELLED)).toBe(false);
    expect(isTransitionAllowed(OrderStatus.DELIVERED, OrderStatus.PENDING)).toBe(false);
    expect(isTransitionAllowed(OrderStatus.CANCELLED, OrderStatus.PENDING)).toBe(false);
  });

  it('cancelling restores stock once; double cancel is a no-op', async () => {
    const { prisma, state } = fakePrisma();
    const controller = new AdminController(prisma);
    await controller.updateOrderStatus('order-1', { status: OrderStatus.CANCELLED });
    expect(state.stock.get('v1')).toBe(10);
    expect(state.stock.get('v2')).toBe(10);
    await controller.updateOrderStatus('order-1', { status: OrderStatus.CANCELLED });
    expect(state.stock.get('v1')).toBe(10);
    expect(state.stock.get('v2')).toBe(10);
  });

  it('rejects invalid transitions', async () => {
    const { prisma, state } = fakePrisma();
    state.order.status = OrderStatus.DELIVERED;
    const controller = new AdminController(prisma);
    await expect(
      controller.updateOrderStatus('order-1', { status: OrderStatus.PENDING }),
    ).rejects.toThrow('مجاز نیست');
  });
});

describe('admin variant price/stock editing', () => {
  it('rejects price 0 server-side', async () => {
    const dto = plainToInstance(UpdateVariantDto, { priceToman: 0, stock: 5 });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('clearing price (null) truly sets «قیمت به‌زودی»', async () => {
    const { prisma, state } = fakePrisma();
    const controller = new AdminController(prisma);
    await controller.updateVariant('v1', { priceToman: null, stock: 8 });
    expect(state.variant.priceToman).toBeNull();
  });

  it('omitting price leaves it unchanged', async () => {
    const { prisma, state } = fakePrisma();
    const controller = new AdminController(prisma);
    await controller.updateVariant('v1', { stock: 3 });
    expect(state.variant.priceToman).toBe(3_199_000);
    expect(state.variant.stock).toBe(3);
  });
});
