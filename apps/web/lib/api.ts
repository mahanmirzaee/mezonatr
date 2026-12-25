/**
 * Storefront data access.
 *
 * Fetches from the NestJS API. When the API is unreachable (or the catalog
 * is still empty in this foundation round) it returns clearly-marked dev
 * fallback products so the design can be reviewed; the UI shows a banner
 * whenever fallback data is in use. Fallback items have no price, exactly
 * like real products before prices are entered.
 */

export type Gender = 'MEN' | 'WOMEN' | 'UNISEX';

export interface ProductVariant {
  id: string;
  volumeMl: number;
  priceToman: number | null;
  compareAtToman: number | null;
  stock: number;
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
  season: string | null;
  imageUrl: string | null;
  image50Url: string | null;
  image100Url: string | null;
  isBestseller: boolean;
  isNew: boolean;
  variants: ProductVariant[];
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

function fallbackVariant(id: string, volumeMl: number): ProductVariant {
  return { id, volumeMl, priceToman: null, compareAtToman: null, stock: 0 };
}

const DEV_FALLBACK: Product[] = [
  {
    id: 'dev-1', slug: 'dev-sample-men', nameFa: 'عطر نمونه‌ی مردانه', nameEn: 'Dev Sample Men',
    brand: 'مزون عطر', gender: 'MEN', description: 'داده‌ی نمایشی توسعه؛ کاتالوگ واقعی در مرحله‌ی بعد وارد می‌شود.',
    notes: 'نت‌های گرم و چوبی', season: 'پاییز و زمستان', imageUrl: null, image50Url: null, image100Url: null,
    isBestseller: true, isNew: false,
    variants: [fallbackVariant('dev-1-50', 50), fallbackVariant('dev-1-100', 100)],
  },
  {
    id: 'dev-2', slug: 'dev-sample-women', nameFa: 'عطر نمونه‌ی زنانه', nameEn: 'Dev Sample Women',
    brand: 'مزون عطر', gender: 'WOMEN', description: 'داده‌ی نمایشی توسعه؛ کاتالوگ واقعی در مرحله‌ی بعد وارد می‌شود.',
    notes: 'نت‌های گلی و لطیف', season: 'بهار و تابستان', imageUrl: null, image50Url: null, image100Url: null,
    isBestseller: true, isNew: true,
    variants: [fallbackVariant('dev-2-50', 50), fallbackVariant('dev-2-100', 100)],
  },
  {
    id: 'dev-3', slug: 'dev-sample-unisex', nameFa: 'عطر نمونه‌ی یونیسکس', nameEn: 'Dev Sample Unisex',
    brand: 'مزون عطر', gender: 'UNISEX', description: 'داده‌ی نمایشی توسعه؛ کاتالوگ واقعی در مرحله‌ی بعد وارد می‌شود.',
    notes: 'نت‌های تازه و مرکباتی', season: 'چهار فصل', imageUrl: null, image50Url: null, image100Url: null,
    isBestseller: false, isNew: true,
    variants: [fallbackVariant('dev-3-50', 50), fallbackVariant('dev-3-100', 100)],
  },
];

export interface ProductListResult {
  products: Product[];
  usingFallback: boolean;
}

export async function fetchProducts(params: {
  gender?: Gender;
  search?: string;
} = {}): Promise<ProductListResult> {
  const query = new URLSearchParams();
  if (params.gender) query.set('gender', params.gender);
  if (params.search) query.set('search', params.search);
  try {
    const res = await fetch(`${API_URL}/products?${query.toString()}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    const products = (await res.json()) as Product[];
    if (products.length === 0) {
      return { products: filterFallback(params), usingFallback: true };
    }
    return { products, usingFallback: false };
  } catch {
    return { products: filterFallback(params), usingFallback: true };
  }
}

function filterFallback(params: { gender?: Gender; search?: string }): Product[] {
  return DEV_FALLBACK.filter((product) => {
    if (params.gender === 'MEN' && product.gender === 'WOMEN') return false;
    if (params.gender === 'WOMEN' && product.gender === 'MEN') return false;
    if (params.gender === 'UNISEX' && product.gender !== 'UNISEX') return false;
    if (params.search && !product.nameFa.includes(params.search)) return false;
    return true;
  });
}

export async function fetchProduct(slug: string): Promise<Product | null> {
  try {
    const res = await fetch(`${API_URL}/products/${encodeURIComponent(slug)}`, {
      next: { revalidate: 60 },
    });
    if (res.ok) return (await res.json()) as Product;
  } catch {
    // fall through to dev fallback
  }
  return DEV_FALLBACK.find((product) => product.slug === slug) ?? null;
}

export function formatPrice(priceToman: number | null): string {
  if (priceToman === null) return 'قیمت به‌زودی';
  return `${priceToman.toLocaleString('fa-IR')} تومان`;
}
