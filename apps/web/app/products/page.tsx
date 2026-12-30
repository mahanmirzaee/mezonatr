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
import { brandPageFor } from '@/lib/brands';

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

const GENDER_PILLS: { value: Gender | undefined; label: string }[] = [
  { value: undefined, label: 'همه' },
  { value: 'MEN', label: 'مردانه' },
  { value: 'WOMEN', label: 'زنانه' },
  { value: 'UNISEX', label: 'یونیسکس' },
];

const PAGE_SIZE = 12;

interface SearchParams {
  gender?: string;
  search?: string;
  season?: string;
  scentFamily?: string;
  sort?: string;
  brand?: string | string[];
  page?: string;
}

function parseParams(raw: SearchParams) {
  const gender =
    raw.gender === 'MEN' || raw.gender === 'WOMEN' || raw.gender === 'UNISEX'
      ? (raw.gender as Gender)
      : undefined;
  const sort = SORT_OPTIONS.some((option) => option.value === raw.sort)
    ? (raw.sort as SortKey)
    : 'newest';
  const brands = (Array.isArray(raw.brand) ? raw.brand : raw.brand ? [raw.brand] : [])
    .map((brand) => brand.trim())
    .filter(Boolean);
  const pageNumber = Number.parseInt(raw.page ?? '', 10);
  return {
    gender,
    search: raw.search?.trim() || undefined,
    season: SEASON_OPTIONS.includes(raw.season ?? '') ? raw.season : undefined,
    scentFamily: SCENT_FAMILY_OPTIONS.includes(raw.scentFamily ?? '')
      ? raw.scentFamily
      : undefined,
    sort,
    brands,
    page: Number.isFinite(pageNumber) && pageNumber > 0 ? pageNumber : 1,
  };
}

type ParsedParams = ReturnType<typeof parseParams>;

/** Build a /products href from the current filters, with overrides applied. */
function buildHref(
  params: ParsedParams,
  overrides: Partial<{ gender: Gender | undefined; page: number }>,
): string {
  const gender = 'gender' in overrides ? overrides.gender : params.gender;
  const page = 'page' in overrides ? overrides.page : params.page;
  const query = new URLSearchParams();
  if (gender) query.set('gender', gender);
  if (params.search) query.set('search', params.search);
  if (params.season) query.set('season', params.season);
  if (params.scentFamily) query.set('scentFamily', params.scentFamily);
  if (params.sort !== 'newest') query.set('sort', params.sort);
  for (const brand of params.brands) query.append('brand', brand);
  if (page && page > 1) query.set('page', String(page));
  const qs = query.toString();
  return qs ? `/products?${qs}` : '/products';
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { gender } = parseParams(await searchParams);
  const title = (gender && TITLES[gender]) || 'همه‌ی محصولات';
  const description = `${title} در مزون عطر، در حجم‌های ۵۰ و ۱۰۰ میل با اتومایزر هدیه برای خرید دو عطر.`;
  return {
    title,
    description,
    alternates: {
      // The gender listings are in the sitemap, so each is its own
      // canonical; the plain listing canonicalizes to itself.
      canonical: gender ? `/products?gender=${gender}` : '/products',
    },
    openGraph: {
      title: `${title} | مزون عطر`,
      description,
      locale: 'fa_IR',
      type: 'website',
    },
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
    params.gender ||
      params.search ||
      params.season ||
      params.scentFamily ||
      params.brands.length > 0,
  );

  // Brand filter (Figma design): the API has no brand parameter, so the
  // brand list comes from the already-fetched result set and the selected
  // brands filter it locally — result count and pagination stay consistent.
  const brandOptions = [...new Set(products.map((product) => product.brand))];
  const filtered =
    params.brands.length > 0
      ? products.filter((product) => params.brands.includes(product.brand))
      : products;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(params.page, totalPages);
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <h1 className="section-title">{title}</h1>
      <div className="gender-pills" role="group" aria-label="دسته‌بندی جنسیت">
        {GENDER_PILLS.map((pill) => (
          <Link
            key={pill.label}
            href={buildHref(params, { gender: pill.value, page: 1 })}
            className={
              params.gender === pill.value ? 'gender-pill active' : 'gender-pill'
            }
            aria-pressed={params.gender === pill.value}
          >
            {pill.label}
          </Link>
        ))}
      </div>
      <form className="filters" method="get" action="/products" role="search">
        {params.gender && (
          <input type="hidden" name="gender" value={params.gender} />
        )}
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
        {brandOptions.length > 1 && (
          <fieldset className="field brand-filter">
            <legend>برند</legend>
            <div className="brand-list">
              {brandOptions.map((brand) => {
                const brandPage = brandPageFor(brand);
                return (
                  <div key={brand} className="brand-row">
                    <label className="brand-check">
                      <input
                        type="checkbox"
                        name="brand"
                        value={brand}
                        defaultChecked={params.brands.includes(brand)}
                      />
                      {brand}
                    </label>
                    {brandPage && (
                      <Link
                        href={`/brands/${brandPage.slug}`}
                        className="brand-page-link"
                      >
                        صفحه‌ی برند
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}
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
      ) : filtered.length === 0 ? (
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
            {formatNumber(filtered.length)} محصول پیدا شد.
          </p>
          <section className="grid" aria-label={title}>
            {pageItems.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </section>
          {totalPages > 1 && (
            <nav className="pagination" aria-label="صفحه‌بندی محصولات">
              {page > 1 && (
                <Link
                  href={buildHref(params, { page: page - 1 })}
                  className="page-link"
                >
                  قبلی
                </Link>
              )}
              {Array.from({ length: totalPages }, (_, index) => index + 1).map(
                (pageNumber) => (
                  <Link
                    key={pageNumber}
                    href={buildHref(params, { page: pageNumber })}
                    className={
                      pageNumber === page ? 'page-link active' : 'page-link'
                    }
                    aria-current={pageNumber === page ? 'page' : undefined}
                  >
                    {formatNumber(pageNumber)}
                  </Link>
                ),
              )}
              {page < totalPages && (
                <Link
                  href={buildHref(params, { page: page + 1 })}
                  className="page-link"
                >
                  بعدی
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}
