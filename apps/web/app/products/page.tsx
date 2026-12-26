import type { Metadata } from 'next';
import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import {
  fetchProducts,
  formatNumber,
  SCENT_FAMILY_OPTIONS,
  SEASON_OPTIONS,
  type Gender,
  type SortKey,
} from '@/lib/api';

const TITLES: Record<string, string> = {
  MEN: 'عطر مردانه',
  WOMEN: 'عطر زنانه',
  UNISEX: 'عطر یونیسکس',
};

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'تازه‌ترین' },
  { value: 'bestseller', label: 'پرفروش‌ترین' },
  { value: 'price-asc', label: 'قیمت از کم به زیاد' },
  { value: 'price-desc', label: 'قیمت از زیاد به کم' },
];

interface SearchParams {
  gender?: string;
  search?: string;
  season?: string;
  scentFamily?: string;
  sort?: string;
}

function parseParams(raw: SearchParams) {
  const gender =
    raw.gender === 'MEN' || raw.gender === 'WOMEN' || raw.gender === 'UNISEX'
      ? (raw.gender as Gender)
      : undefined;
  const sort = SORT_OPTIONS.some((option) => option.value === raw.sort)
    ? (raw.sort as SortKey)
    : 'newest';
  return {
    gender,
    search: raw.search?.trim() || undefined,
    season: SEASON_OPTIONS.includes(raw.season ?? '') ? raw.season : undefined,
    scentFamily: SCENT_FAMILY_OPTIONS.includes(raw.scentFamily ?? '')
      ? raw.scentFamily
      : undefined,
    sort,
  };
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { gender } = parseParams(await searchParams);
  const title = (gender && TITLES[gender]) || 'همه‌ی محصولات';
  return {
    title,
    description: `${title} در مزون عطر، در حجم‌های ۵۰ و ۱۰۰ میل با اتومایزر هدیه برای خرید دو عطر.`,
  };
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = parseParams(await searchParams);
  const { products, ok } = await fetchProducts(params);
  const title = (params.gender && TITLES[params.gender]) || 'همه‌ی محصولات';
  const hasFilters = Boolean(
    params.gender || params.search || params.season || params.scentFamily,
  );

  return (
    <>
      <h1 className="section-title">{title}</h1>
      <form className="filters" method="get" action="/products" role="search">
        <label className="field field-search">
          جست‌وجو
          <input
            type="search"
            name="search"
            defaultValue={params.search ?? ''}
            placeholder="نام عطر یا برند، فارسی یا انگلیسی"
          />
        </label>
        <label className="field">
          دسته
          <select name="gender" defaultValue={params.gender ?? ''}>
            <option value="">همه‌ی دسته‌ها</option>
            <option value="MEN">مردانه</option>
            <option value="WOMEN">زنانه</option>
            <option value="UNISEX">یونیسکس</option>
          </select>
        </label>
        <label className="field">
          فصل مناسب
          <select name="season" defaultValue={params.season ?? ''}>
            <option value="">همه‌ی فصل‌ها</option>
            {SEASON_OPTIONS.map((season) => (
              <option key={season} value={season}>
                {season}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          خانواده‌ی بویایی
          <select name="scentFamily" defaultValue={params.scentFamily ?? ''}>
            <option value="">همه‌ی خانواده‌ها</option>
            {SCENT_FAMILY_OPTIONS.map((family) => (
              <option key={family} value={family}>
                {family}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          مرتب‌سازی
          <select name="sort" defaultValue={params.sort}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="filter-actions">
          <button type="submit" className="btn btn-primary">
            اعمال فیلتر
          </button>
          {hasFilters && (
            <Link href="/products" className="btn btn-ghost">
              پاک کردن فیلترها
            </Link>
          )}
        </div>
      </form>

      {!ok ? (
        <p className="empty-state" role="alert">
          ارتباط با سرور محصولات برقرار نشد؛ کمی بعد دوباره تلاش کنید.
        </p>
      ) : products.length === 0 ? (
        <div className="empty-state">
          <p>
            {hasFilters
              ? 'با این فیلترها محصولی پیدا نشد؛ فیلترها را کمتر کنید.'
              : 'محصولات به‌زودی در فروشگاه قرار می‌گیرند.'}
          </p>
          {hasFilters && (
            <Link href="/products" className="btn btn-primary">
              مشاهده‌ی همه‌ی محصولات
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="result-count">
            {formatNumber(products.length)} محصول پیدا شد.
          </p>
          <section className="grid" aria-label={title}>
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </section>
        </>
      )}
    </>
  );
}
