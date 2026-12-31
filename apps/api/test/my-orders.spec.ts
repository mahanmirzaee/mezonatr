import { OrderStatus } from '@prisma/client';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { OrdersService } from '../src/orders/orders.service';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * «سفارش‌های من»: a signed-in customer sees orders attached to the
 * account AND guest orders placed with the same email — never anyone
 * else's order. The fake Prisma applies the same OR filter the
 * service builds, so a wrong filter fails the test.
 */
interface FakeOrder {
  id: string;
  userId: string | null;
  customerEmail: string | null;
  orderNumber: string;
  trackingCode: string;
  status: OrderStatus;
  createdAt: Date;
  totalToman: number;
  giftAtomizer: boolean;
  items: unknown[];
}

const ORDERS: FakeOrder[] = [
  { id: 'own', userId: 'user-1', customerEmail: 'amir@example.com', orderNumber: 'MZ-1', trackingCode: 'CODE1', status: OrderStatus.PENDING, createdAt: new Date(), totalToman: 100, giftAtomizer: false, items: [] },
  { id: 'guest-same-email', userId: null, customerEmail: 'Amir@Example.com', orderNumber: 'MZ-2', trackingCode: 'CODE2', status: OrderStatus.SHIPPED, createdAt: new Date(), totalToman: 200, giftAtomizer: false, items: [] },
  { id: 'someone-else', userId: 'user-2', customerEmail: 'other@example.com', orderNumber: 'MZ-3', trackingCode: 'CODE3', status: OrderStatus.PENDING, createdAt: new Date(), totalToman: 300, giftAtomizer: false, items: [] },
  { id: 'guest-other-email', userId: null, customerEmail: 'stranger@example.com', orderNumber: 'MZ-4', trackingCode: 'CODE4', status: OrderStatus.PENDING, createdAt: new Date(), totalToman: 400, giftAtomizer: false, items: [] },
];

function service() {
  const prisma = {
    order: {
      findMany: jest.fn(async ({ where }: { where: { OR: Record<string, unknown>[] } }) =>
        ORDERS.filter((order) =>
          where.OR.some((cond) => {
            if ('userId' in cond) return order.userId === cond.userId;
            const email = cond.customerEmail as { equals: string };
            return order.customerEmail?.toLowerCase() === email.equals.toLowerCase();
          }),
        ),
      ),
    },
  };
  return new OrdersService(prisma as unknown as PrismaService);
}

describe('my orders (GET /orders/mine service)', () => {
  it('returns the account order and the guest order with the same email', async () => {
    const result = await service().mine('user-1', 'amir@example.com');
    expect(result.map((o) => o.id).sort()).toEqual(['guest-same-email', 'own']);
    expect(result.find((o) => o.id === 'guest-same-email')?.trackingCode).toBe('CODE2');
  });

  it('never returns another customer order', async () => {
    const result = await service().mine('user-1', 'amir@example.com');
    expect(result.map((o) => o.id)).not.toContain('someone-else');
    expect(result.map((o) => o.id)).not.toContain('guest-other-email');
  });

  it('without an account email only account orders match', async () => {
    const result = await service().mine('user-1', null);
    expect(result.map((o) => o.id)).toEqual(['own']);
  });

  it('rejects requests without a session', async () => {
    const guard = new JwtAuthGuard({ verifyAsync: jest.fn() } as never);
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    } as never;
    await expect(guard.canActivate(context)).rejects.toThrow();
  });
});
