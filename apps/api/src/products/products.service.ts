import { Injectable, NotFoundException } from '@nestjs/common';
import { Gender, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { applyProductDiscount } from './product-rules';

export interface ListProductsQuery {
  gender?: string;
  search?: string;
  bestseller?: string;
  isNew?: string;
  season?: string;
  scentFamily?: string;
  sort?: string;
  /** Optional 1-based page + page size; omitted = full list (legacy). */
  page?: string;
  limit?: string;
}

/** Clamp optional pagination params; undefined page/limit = no paging. */
export function paginate<T>(items: T[], page?: string, limit?: string): T[] {
  if (page === undefined && limit === undefined) return items;
  const size = Math.min(100, Math.max(1, Number.parseInt(limit ?? '24', 10) || 24));
  const pageNumber = Math.max(1, Number.parseInt(page ?? '1', 10) || 1);
  const start = (pageNumber - 1) * size;
  return items.slice(start, start + size);
}

export type ProductSort = 'newest' | 'bestseller' | 'price-asc' | 'price-desc';

/**
 * Public stock state. Exact counts are internal: customers only see
 * whether a variant is available, running low, or gone. «رو به اتمام»
 * starts at 3 or fewer — with the shop's 10–15 starting stock, a higher
 * threshold would mark most of the catalog as nearly gone.
 */
export const LOW_STOCK_THRESHOLD = 3;
export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export function stockStatus(stock: number): StockStatus {
  if (stock <= 0) return 'OUT_OF_STOCK';
  if (stock <= LOW_STOCK_THRESHOLD) return 'LOW_STOCK';
  return 'IN_STOCK';
}

/**
 * Strip exact stock from a product before it leaves the public API:
 * no count, and nothing derived from the count beyond the three-state
 * status. The cart UI caps quantity at the per-line order limit (20)
 * and the server re-checks real stock at checkout.
 *
 * The admin's manual «ناموجود» switch (Product.manualOutOfStock)
 * overrides the counts entirely: every variant reads OUT_OF_STOCK
 * even while its stored stock is still positive, because the physical
 * shelf can be empty before the numbers are updated. Order creation
 * enforces the same flag server-side.
 */
export function toPublicProduct<
  T extends {
    manualOutOfStock?: boolean | null;
    variants: Array<Record<string, unknown> & { stock: number }>;
  },
>(product: T) {
  const manualOut = product.manualOutOfStock === true;
  return {
    ...product,
    manualOutOfStock: manualOut,
    variants: product.variants.map((variant) => {
      const { stock, ...rest } = variant;
      return {
        ...rest,
        stockStatus: manualOut ? 'OUT_OF_STOCK' : stockStatus(stock),
        inStock: !manualOut && stock > 0,
      };
    }),
  };
}

/**
 * Deterministic «تازه‌ترین‌ها» order: explicit newOrder from the
 * catalog (1 = first), never seed creation timestamps. Models without
 * an explicit order keep their incoming order after the ordered ones.
 */
export function sortByNewOrder<T>(products: T[]): T[] {
  const orderOf = (product: T): number =>
    (product as { newOrder?: number | null }).newOrder ??
    Number.MAX_SAFE_INTEGER;
  return [...products].sort((a, b) => orderOf(a) - orderOf(b));
}

/**
 * Which genders belong to a storefront section: unisex models appear in the
 * men's and women's sections too. Undefined = no gender filter.
 */
export function gendersForSection(gender?: string): Gender[] | undefined {
  if (gender === 'MEN') return [Gender.MEN, Gender.UNISEX];
  if (gender === 'WOMEN') return [Gender.WOMEN, Gender.UNISEX];
  if (gender === 'UNISEX') return [Gender.UNISEX];
  return undefined;
}

/** Cheapest priced variant, or null when every variant is «قیمت به‌زودی». */
export function minVariantPrice(
  variants: ReadonlyArray<{ priceToman: number | null }>,
): number | null {
  const prices = variants
    .map((variant) => variant.priceToman)
    .filter((price): price is number => price !== null);
  return prices.length > 0 ? Math.min(...prices) : null;
}

/**
 * Price comparator by cheapest variant. Unpriced products always sort LAST,
 * in both directions, so «قیمت به‌زودی» items never crowd the top.
 */
export function compareByPrice(
  a: { variants: ReadonlyArray<{ priceToman: number | null }> },
  b: { variants: ReadonlyArray<{ priceToman: number | null }> },
  direction: 'asc' | 'desc',
): number {
  const priceA = minVariantPrice(a.variants);
  const priceB = minVariantPrice(b.variants);
  if (priceA === null && priceB === null) return 0;
  if (priceA === null) return 1;
  if (priceB === null) return -1;
  return direction === 'asc' ? priceA - priceB : priceB - priceA;
}

/**
 * In-memory price sort (the catalog is ~53 items; Prisma cannot order by a
 * related min). Stable: equal/unpriced items keep the incoming order, which
 * the query sets to bestseller-first, newest-first.
 */
export function sortProductsByPrice<
  T extends { variants: ReadonlyArray<{ priceToman: number | null }> },
>(products: T[], direction: 'asc' | 'desc'): T[] {
  return [...products].sort((a, b) => compareByPrice(a, b, direction));
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = { isActive: true };

    const genders = gendersForSection(query.gender);
    if (genders) where.gender = { in: genders };

    if (query.bestseller === 'true') where.isBestseller = true;
    if (query.isNew === 'true') where.isNew = true;

    // Contains (not exact) so e.g. season=پاییز matches «پاییز و زمستان» and
    // scentFamily=چوبی matches «چوبی شرقی».
    if (query.season?.trim()) {
      where.season = { contains: query.season.trim(), mode: 'insensitive' };
    }
    if (query.scentFamily?.trim()) {
      where.scentFamily = { contains: query.scentFamily.trim(), mode: 'insensitive' };
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      const contains = { contains: term, mode: 'insensitive' as const };
      // @ts-ignore
      // @ts-ignore
      where.OR = [
        { nameFa: contains },
        { nameEn: contains },
        { brand: contains },
        { keywords: contains },
        { notes: contains },
        { notesTop: contains },
        { notesHeart: contains },
        { notesBase: contains },
      ];
    }

    const sort = query.sort as ProductSort | undefined;
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      sort === 'newest'
        ? // Explicit catalog order first; createdAt only as a tiebreak.
          // Cast: a stale generated client may not know newOrder yet.
          [
            { newOrder: { sort: 'asc', nulls: 'last' } },
            { createdAt: 'desc' },
          ] as Prisma.ProductOrderByWithRelationInput[]
        : // 'bestseller', price sorts (pre-sort for stable ties) and default.
          [{ isBestseller: 'desc' }, { createdAt: 'desc' }];

    const products = await this.prisma.product.findMany({
      where,
      include: { variants: { orderBy: { volumeMl: 'asc' } } },
      orderBy,
    });

    // Discounts rewrite prices BEFORE sorting, so price sorts compare
    // the prices customers actually pay, not the original ones.
    const priced = products.map((product) => applyProductDiscount(product));
    const ordered =
      sort === 'price-asc'
        ? sortProductsByPrice(priced, 'asc')
        : sort === 'price-desc'
          ? sortProductsByPrice(priced, 'desc')
          : sort === 'newest' || query.isNew === 'true'
            ? sortByNewOrder(priced)
            : priced;
    return paginate(ordered, query.page, query.limit).map(toPublicProduct);
  }

  async detail(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      include: { variants: { orderBy: { volumeMl: 'asc' } } },
    });
    if (!product) throw new NotFoundException('این محصول پیدا نشد');
    return toPublicProduct(applyProductDiscount(product));
  }
}
