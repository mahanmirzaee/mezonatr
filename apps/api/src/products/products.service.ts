import { Injectable, NotFoundException } from '@nestjs/common';
import { Gender, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface ListProductsQuery {
  gender?: string;
  search?: string;
  bestseller?: string;
  isNew?: string;
  season?: string;
  scentFamily?: string;
  sort?: string;
}

export type ProductSort = 'newest' | 'bestseller' | 'price-asc' | 'price-desc';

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
        ? [{ createdAt: 'desc' }]
        : // 'bestseller', price sorts (pre-sort for stable ties) and default.
          [{ isBestseller: 'desc' }, { createdAt: 'desc' }];

    const products = await this.prisma.product.findMany({
      where,
      include: { variants: { orderBy: { volumeMl: 'asc' } } },
      orderBy,
    });

    if (sort === 'price-asc') return sortProductsByPrice(products, 'asc');
    if (sort === 'price-desc') return sortProductsByPrice(products, 'desc');
    return products;
  }

  async detail(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      include: { variants: { orderBy: { volumeMl: 'asc' } } },
    });
    if (!product) throw new NotFoundException('این محصول پیدا نشد');
    return product;
  }
}
