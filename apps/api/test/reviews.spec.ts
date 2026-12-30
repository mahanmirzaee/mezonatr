import { OrderStatus, ReviewStatus } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AdminController } from '../src/admin/admin.controller';
import { CreateReviewDto } from '../src/reviews/reviews.dto';
import {
  ReviewsService,
  summarizeReviews,
  toPublicReview,
} from '../src/reviews/reviews.service';

/** In-memory stand-in for the review slice of Prisma. */
function fakePrisma() {
  const state = {
    product: { id: 'p1', slug: 'versace-eros' },
    reviews: [] as any[],
    // userIds with a DELIVERED order containing product p1.
    deliveredBuyers: new Set<string>(['buyer-1']),
    seq: 0,
  };
  const prisma: any = {
    product: {
      findFirst: async ({ where }: any) =>
        where.slug === state.product.slug && where.isActive ? state.product : null,
    },
    order: {
      findFirst: async ({ where }: any) =>
        where.status === OrderStatus.DELIVERED &&
        state.deliveredBuyers.has(where.userId)
          ? { id: 'order-1' }
          : null,
    },
    review: {
      findMany: async ({ where, take }: any) => {
        let rows = state.reviews.filter(
          (r) => r.productId === where.productId && r.status === where.status,
        );
        rows = [...rows].sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
        );
        if (take) rows = rows.slice(0, take);
        return rows.map((r) => ({
          ...r,
          user: { name: r.userName ?? null },
        }));
      },
      findUnique: async ({ where }: any) =>
        state.reviews.find(
          (r) =>
            r.userId === where.userId_productId.userId &&
            r.productId === where.userId_productId.productId,
        ) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const existing = state.reviews.find(
          (r) =>
            r.userId === where.userId_productId.userId &&
            r.productId === where.userId_productId.productId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = {
          id: `review-${++state.seq}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          userName: 'نام نمایشی',
          ...create,
        };
        state.reviews.push(row);
        return row;
      },
      count: async ({ where }: any) =>
        state.reviews.filter((r) => !where?.status || r.status === where.status)
          .length,
      update: async ({ where, data }: any) => {
        const row = state.reviews.find((r) => r.id === where.id);
        if (!row) throw new Error('not found');
        Object.assign(row, data);
        return {
          ...row,
          product: { nameFa: 'ورساچه اروس', slug: 'versace-eros' },
          user: { name: row.userName ?? null, email: null, phone: null },
        };
      },
    },
  };
  return { prisma, state };
}

describe('review summary', () => {
  it('averages approved ratings to one decimal and counts them', () => {
    expect(summarizeReviews([{ rating: 5 }, { rating: 4 }, { rating: 4 }])).toEqual({
      average: 4.3,
      count: 3,
    });
    expect(summarizeReviews([])).toEqual({ average: 0, count: 0 });
  });

  it('public shape never leaks account identifiers', () => {
    const pub = toPublicReview({
      id: 'r1',
      rating: 5,
      body: 'عالی بود',
      status: ReviewStatus.APPROVED,
      isVerifiedPurchase: true,
      createdAt: new Date(),
      user: { name: '  سارا  ' },
    } as any);
    expect(pub.authorName).toBe('سارا');
    expect(pub).not.toHaveProperty('email');
    expect(pub).not.toHaveProperty('phone');
  });
});

describe('review submission', () => {
  it('creates a PENDING review and flags a delivered buyer as verified', async () => {
    const { prisma } = fakePrisma();
    const service = new ReviewsService(prisma);
    const saved = await service.submit('buyer-1', 'versace-eros', {
      rating: 5,
      body: 'رایحه‌اش فوق‌العاده‌ست',
    });
    expect(saved.status).toBe(ReviewStatus.PENDING);
    expect(saved.isVerifiedPurchase).toBe(true);
  });

  it('does not flag a customer without a delivered order', async () => {
    const { prisma } = fakePrisma();
    const service = new ReviewsService(prisma);
    const saved = await service.submit('window-shopper', 'versace-eros', {
      rating: 4,
      body: 'هنوز نخریدم ولی بوش خوبه',
    });
    expect(saved.isVerifiedPurchase).toBe(false);
  });

  it('editing reuses the same row and sends it back to PENDING', async () => {
    const { prisma, state } = fakePrisma();
    const service = new ReviewsService(prisma);
    const first = await service.submit('buyer-1', 'versace-eros', {
      rating: 5,
      body: 'متن اول نظر من',
    });
    state.reviews[0].status = ReviewStatus.APPROVED;
    const edited = await service.submit('buyer-1', 'versace-eros', {
      rating: 3,
      body: 'متن ویرایش‌شده‌ی نظر',
    });
    expect(edited.id).toBe(first.id);
    expect(state.reviews).toHaveLength(1);
    expect(edited.status).toBe(ReviewStatus.PENDING);
    expect(edited.rating).toBe(3);
  });

  it('404s for an unknown product', async () => {
    const { prisma } = fakePrisma();
    const service = new ReviewsService(prisma);
    await expect(
      service.submit('buyer-1', 'no-such-slug', { rating: 5, body: 'متن نظر' }),
    ).rejects.toThrow('پیدا نشد');
  });

  it('public list shows APPROVED only, newest first', async () => {
    const { prisma, state } = fakePrisma();
    const service = new ReviewsService(prisma);
    state.reviews.push(
      {
        id: 'a', productId: 'p1', userId: 'u1', rating: 5, body: 'قدیمی',
        status: ReviewStatus.APPROVED, isVerifiedPurchase: false,
        createdAt: new Date('2026-01-01'), updatedAt: new Date(), userName: 'الف',
      },
      {
        id: 'b', productId: 'p1', userId: 'u2', rating: 1, body: 'در انتظار',
        status: ReviewStatus.PENDING, isVerifiedPurchase: false,
        createdAt: new Date('2026-03-01'), updatedAt: new Date(), userName: 'ب',
      },
      {
        id: 'c', productId: 'p1', userId: 'u3', rating: 4, body: 'جدید',
        status: ReviewStatus.APPROVED, isVerifiedPurchase: true,
        createdAt: new Date('2026-02-01'), updatedAt: new Date(), userName: 'ج',
      },
    );
    const result = await service.listPublic('versace-eros');
    expect(result.items.map((r) => r.id)).toEqual(['c', 'a']);
    expect(result.summary).toEqual({ average: 4.5, count: 2 });
  });
});

describe('review DTO validation', () => {
  it('rejects out-of-range ratings and tiny bodies', async () => {
    const bad = plainToInstance(CreateReviewDto, { rating: 6, body: 'خوب' });
    const errors = await validate(bad);
    expect(errors.length).toBeGreaterThan(0);
    const ok = plainToInstance(CreateReviewDto, { rating: 5, body: 'خیلی خوب بود' });
    expect(await validate(ok)).toHaveLength(0);
  });
});

describe('admin review moderation', () => {
  it('lists by status and approves a review', async () => {
    const { prisma, state } = fakePrisma();
    state.reviews.push(
      {
        id: 'r1', productId: 'p1', userId: 'u1', rating: 5, body: 'نظر یک',
        status: ReviewStatus.PENDING, isVerifiedPurchase: true,
        createdAt: new Date(), updatedAt: new Date(), userName: 'الف',
      },
      {
        id: 'r2', productId: 'p1', userId: 'u2', rating: 2, body: 'نظر دو',
        status: ReviewStatus.APPROVED, isVerifiedPurchase: false,
        createdAt: new Date(), updatedAt: new Date(), userName: 'ب',
      },
    );
    const controller = new AdminController(prisma);
    // The fake findMany ignores the admin include shape; assert via count path.
    const pending = await controller.reviews('PENDING');
    expect(pending.total).toBe(1);
    const updated = await controller.updateReviewStatus('r1', {
      status: ReviewStatus.APPROVED,
    });
    expect(updated.status).toBe(ReviewStatus.APPROVED);
  });

  it('404s when moderating a missing review', async () => {
    const { prisma } = fakePrisma();
    const controller = new AdminController(prisma);
    await expect(
      controller.updateReviewStatus('missing', { status: ReviewStatus.REJECTED }),
    ).rejects.toThrow('پیدا نشد');
  });
});
