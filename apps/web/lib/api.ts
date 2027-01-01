/**
 * Storefront data access.
 *
 * Talks to the NestJS API only. There is NO dev fallback catalog: when the
 * API is unreachable or returns nothing, callers get an honest empty/error
 * state (`ok: false` / empty list) and the UI says so. Fake products are
 * never shown to customers.
 */

export type Gender = 'MEN' | 'WOMEN' | 'UNISEX';
export type SortKey = 'newest' | 'bestseller' | 'price-asc' | 'price-desc';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface ProductVariant {
  id: string;
  volumeMl: number;
  priceToman: number | null;
  compareAtToman: number | null;
  /** Exact stock is admin-only; customers get a three-state status. */
  stockStatus: StockStatus;
  inStock: boolean;
  /** Present only on the admin products endpoint. */
  stock?: number;
}

/** Customer-facing stock label; never an exact count. */
export function stockLabel(variant: ProductVariant | undefined): string {
  if (!variant) return 'حجم را انتخاب کنید';
  if (variant.stockStatus === 'OUT_OF_STOCK') return 'ناموجود';
  if (variant.stockStatus === 'LOW_STOCK') return 'رو به اتمام';
  return 'موجود';
}

export interface Product {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  brand: string;
  gender: Gender;
  description: string | null;
  notes: string | null;
  notesTop: string | null;
  notesHeart: string | null;
  notesBase: string | null;
  season: string | null;
  scentFamily: string | null;
  keywords: string | null;
  concentration: string | null;
  imageUrl: string | null;
  imageAltUrl: string | null;
  image50Url: string | null;
  image100Url: string | null;
  isBestseller: boolean;
  isNew: boolean;
  /**
   * Admin-set discount percent (0–90). When > 0, variant priceToman is
   * already the effective price the customer pays and compareAtToman
   * holds the original — the API derives both from this one number.
   */
  discountPercent: number;
  /**
   * The admin's manual «ناموجود» switch. When true, every variant's
   * stockStatus already reads OUT_OF_STOCK in this payload; the flag
   * itself is only rendered by the admin panel (the toggle).
   */
  manualOutOfStock?: boolean;
  /** Explicit order in the «تازه‌ترین‌ها» row (1 = first), if any. */
  newOrder?: number | null;
  /** ISO timestamp from the API; used for the home page's newest row. */
  createdAt?: string;
  variants: ProductVariant[];
}

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export const GENDER_LABEL: Record<Gender, string> = {
  MEN: 'مردانه',
  WOMEN: 'زنانه',
  UNISEX: 'یونیسکس',
};

export const SEASON_OPTIONS = ['بهار', 'تابستان', 'پاییز', 'زمستان', 'چهار فصل'];
export const SCENT_FAMILY_OPTIONS = [
  'چوبی',
  'گلی',
  'مرکباتی',
  'شرقی',
  'شیرین',
  'تازه',
  'ادویه‌ای',
  'چرمی',
  'میوه‌ای',
  'آروماتیک',
];

export interface ProductQuery {
  gender?: Gender;
  search?: string;
  season?: string;
  scentFamily?: string;
  sort?: SortKey;
  bestseller?: boolean;
  isNew?: boolean;
}

export interface ProductListResult {
  products: Product[];
  /** false = API unreachable/error; true = API answered (list may be empty). */
  ok: boolean;
}

function normalize(text: string): string {
  return text.replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLowerCase();
}

/** Persian-aware "contains" (normalizes Arabic ي/ك) — shared matching rule. */
export function includesFa(haystack: string | null | undefined, needle: string): boolean {
  if (!haystack) return false;
  return normalize(haystack).includes(normalize(needle));
}

export type SeasonFa = 'بهار' | 'تابستان' | 'پاییز' | 'زمستان';

/**
 * Current season by the Iranian calendar, approximated on Gregorian
 * dates: بهار from 21 Mar, تابستان from 22 Jun, پاییز from 23 Sep,
 * زمستان from 22 Dec. The homepage computes it per request (the page
 * is dynamic), so the «پیشنهاد فصل» row rotates on its own when the
 * season turns.
 */
export function currentSeasonFa(now: Date): SeasonFa {
  const month = now.getMonth() + 1;
  const day = now.getDate();
  if (month < 3 || (month === 3 && day < 21) || (month === 12 && day >= 22)) {
    return 'زمستان';
  }
  if (month < 6 || (month === 6 && day < 22)) return 'بهار';
  if (month < 9 || (month === 9 && day < 23)) return 'تابستان';
  return 'پاییز';
}

function minPrice(product: Product): number | null {
  const prices = product.variants
    .map((variant) => variant.priceToman)
    .filter((price): price is number => price !== null);
  return prices.length ? Math.min(...prices) : null;
}

/**
 * The API is asked for every filter/sort, and the same rules are re-applied
 * locally so the page stays correct even if an older API ignores a param.
 */
function refine(products: Product[], params: ProductQuery): Product[] {
  let list = [...products];
  if (params.season) {
    list = list.filter(
      (p) => includesFa(p.season, params.season!) || includesFa(p.season, 'چهار فصل'),
    );
  }
  if (params.scentFamily) {
    list = list.filter(
      (p) =>
        includesFa(p.scentFamily, params.scentFamily!) ||
        includesFa(p.keywords, params.scentFamily!) ||
        includesFa(p.notes, params.scentFamily!),
    );
  }
  if (params.search) {
    const term = params.search;
    list = list.filter(
      (p) =>
        includesFa(p.nameFa, term) ||
        includesFa(p.nameEn, term) ||
        includesFa(p.brand, term) ||
        includesFa(p.keywords, term) ||
        includesFa(p.notes, term),
    );
  }
  switch (params.sort) {
    case 'bestseller':
      list.sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller));
      break;
    case 'price-asc':
    case 'price-desc': {
      const dir = params.sort === 'price-asc' ? 1 : -1;
      list.sort((a, b) => {
        const pa = minPrice(a);
        const pb = minPrice(b);
        if (pa === null && pb === null) return 0;
        if (pa === null) return 1; // unpriced always last
        if (pb === null) return -1;
        return (pa - pb) * dir;
      });
      break;
    }
    case 'newest':
      // Explicit catalog order, never seed timestamps.
      list.sort(
        (a, b) =>
          (a.newOrder ?? Number.MAX_SAFE_INTEGER) -
          (b.newOrder ?? Number.MAX_SAFE_INTEGER),
      );
      break;
    default:
      break;
  }
  return list;
}

export async function fetchProducts(
  params: ProductQuery = {},
): Promise<ProductListResult> {
  const query = new URLSearchParams();
  if (params.gender) query.set('gender', params.gender);
  if (params.search) query.set('search', params.search);
  if (params.season) query.set('season', params.season);
  if (params.scentFamily) query.set('scentFamily', params.scentFamily);
  if (params.sort) query.set('sort', params.sort);
  if (params.bestseller) query.set('bestseller', 'true');
  if (params.isNew) query.set('isNew', 'true');
  try {
    const res = await fetch(`${API_URL}/products?${query.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return { products: [], ok: false };
    const products = (await res.json()) as Product[];
    if (!Array.isArray(products)) return { products: [], ok: false };
    return { products: refine(products, params), ok: true };
  } catch {
    return { products: [], ok: false };
  }
}

export interface ProductResult {
  product: Product | null;
  /** false = API unreachable/error (not the same as a missing product). */
  ok: boolean;
}

export async function fetchProduct(slug: string): Promise<ProductResult> {
  try {
    const res = await fetch(`${API_URL}/products/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (res.status === 404) return { product: null, ok: true };
    if (!res.ok) return { product: null, ok: false };
    return { product: (await res.json()) as Product, ok: true };
  } catch {
    return { product: null, ok: false };
  }
}

export interface PublicReview {
  id: string;
  rating: number;
  body: string;
  createdAt: string;
  authorName: string;
  isVerifiedPurchase: boolean;
}

export interface ProductReviewsData {
  summary: { average: number; count: number };
  items: PublicReview[];
}

/**
 * Approved reviews for a product (the API returns APPROVED only).
 * null = API unreachable/error, in which case callers omit the whole
 * reviews block rather than showing anything invented.
 */
export async function fetchProductReviews(
  slug: string,
): Promise<ProductReviewsData | null> {
  try {
    const res = await fetch(
      `${API_URL}/products/${encodeURIComponent(slug)}/reviews`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as ProductReviewsData;
    if (!data || typeof data.summary?.count !== 'number' || !Array.isArray(data.items)) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function formatPrice(priceToman: number | null | undefined): string {
  if (priceToman === null || priceToman === undefined) return 'قیمت به‌زودی';
  return `${priceToman.toLocaleString('fa-IR')} تومان`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('fa-IR');
}

/** Image for a chosen volume; falls back to the main photo. */
export function imageForVolume(
  product: Product,
  volumeMl: number | null,
): string | null {
  if (volumeMl === 50) return product.image50Url ?? product.imageUrl;
  if (volumeMl === 100) return product.image100Url ?? product.imageUrl;
  return product.imageUrl;
}
