import { Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, ReviewStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './reviews.dto';

export interface ReviewSummary {
  /** Mean of APPROVED ratings, one decimal; 0 when there are none. */
  average: number;
  count: number;
}

/**
 * Rating summary over APPROVED reviews only. Pending and rejected
 * reviews never reach the storefront or the structured data.
 */
export function summarizeReviews(
  reviews: ReadonlyArray<{ rating: number }>,
): ReviewSummary {
  if (reviews.length === 0) return { average: 0, count: 0 };
  const total = reviews.reduce((sum, review) => sum + review.rating, 0);
  return {
    average: Math.round((total / reviews.length) * 10) / 10,
    count: reviews.length,
  };
}

interface ReviewRow {
  id: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  isVerifiedPurchase: boolean;
  createdAt: Date;
  user?: { name: string | null } | null;
}

/**
 * Public shape of a review: the author's display name only — never the
 * email or phone behind the account.
 */
export function toPublicReview(review: ReviewRow) {
  return {
    id: review.id,
    rating: review.rating,
    body: review.body,
    createdAt: review.createdAt,
    authorName: review.user?.name?.trim() || 'مشتری مزون عطر',
    isVerifiedPurchase: review.isVerifiedPurchase,
  };
}

/** Cap on reviews returned to the product page in one response. */
export const PUBLIC_REVIEW_LIMIT = 50;

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  private async productBySlug(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('این محصول پیدا نشد');
    return product;
  }

  /** Approved reviews (newest first) plus their summary, for one product. */
  async listPublic(slug: string) {
    const product = await this.productBySlug(slug);
    const reviews = await this.prisma.review.findMany({
      where: { productId: product.id, status: ReviewStatus.APPROVED },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true } } },
    });
    return {
      // The summary covers every approved review; only the list is capped.
      summary: summarizeReviews(reviews),
      items: reviews.slice(0, PUBLIC_REVIEW_LIMIT).map(toPublicReview),
    };
  }

  /** The caller's own review for a product (any status), or null. */
  async mine(userId: string, slug: string) {
    const product = await this.productBySlug(slug);
    const review = await this.prisma.review.findUnique({
      where: { userId_productId: { userId, productId: product.id } },
    });
    if (!review) return null;
    return {
      id: review.id,
      rating: review.rating,
      body: review.body,
      status: review.status,
      isVerifiedPurchase: review.isVerifiedPurchase,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  /**
   * Create or edit the caller's review. One review per customer per
   * product (the unique pair): re-submitting updates the same row and
   * sends it back to PENDING, so an edited review is re-moderated
   * before anything public changes. The verified-purchase flag is
   * computed here, at submit time, from a DELIVERED order of this
   * customer that contains the product.
   */
  async submit(userId: string, slug: string, dto: CreateReviewDto) {
    const product = await this.productBySlug(slug);
    const delivered = await this.prisma.order.findFirst({
      where: {
        userId,
        status: OrderStatus.DELIVERED,
        items: { some: { variant: { productId: product.id } } },
      },
      select: { id: true },
    });
    const isVerifiedPurchase = delivered !== null;
    const body = dto.body.trim();
    const review = await this.prisma.review.upsert({
      where: { userId_productId: { userId, productId: product.id } },
      create: {
        userId,
        productId: product.id,
        rating: dto.rating,
        body,
        status: ReviewStatus.PENDING,
        isVerifiedPurchase,
      },
      update: {
        rating: dto.rating,
        body,
        status: ReviewStatus.PENDING,
        isVerifiedPurchase,
      },
    });
    return {
      id: review.id,
      rating: review.rating,
      body: review.body,
      status: review.status,
      isVerifiedPurchase: review.isVerifiedPurchase,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }
}
