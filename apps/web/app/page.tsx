import type { Metadata } from 'next';
import Link from 'next/link';
import HeroParticles from '@/components/HeroParticles';
import HeroSlider, { type HeroSlide } from '@/components/HeroSlider';
import ProductCard from '@/components/ProductCard';
import RevealOnScroll from '@/components/RevealOnScroll';
import { currentSeasonFa, fetchProducts, includesFa, type Product } from '@/lib/api';
import { BRAND_PAGES, brandPageFor } from '@/lib/brands';

// Always render against the live catalog (prices/stock change in admin).
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
  // Social shares of the homepage should carry the full store title and
  // description, not the bare brand name the root layout defaults to.
  openGraph: {
    title: 'مزون عطر | عطر و ادکلن مردانه، زنانه و یونیسکس',
    description:
      'فروشگاه مزون عطر؛ عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل، با ارسال در تهران و شهرستان‌ها و اتومایزر هدیه برای خرید دو عطر.',
    locale: 'fa_IR',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'مزون عطر | عطر و ادکلن مردانه، زنانه و یونیسکس',
    description:
      'عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل، با اتومایزر هدیه برای خرید دو عطر.',
  },
};

function ProductRow({
  title,
  href,
  products,
}: {
  title: string;
  href: string;
  products: Product[];
}) {
  if (products.length === 0) return null;
  return (
    <section className="home-section reveal" aria-label={title}>
      <div className="section-head">
        <h2 className="section-title">{title}</h2>
        <Link href={href} className="section-more">
          مشاهده‌ی همه
        </Link>
      </div>
      <div className="row-scroll">
        {products.slice(0, 10).map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}

export default async function HomePage() {
  // One catalog fetch for the whole page (review fix): the five rows are
  // derived locally instead of five API round-trips that each returned
  // the full catalog. Section rules match the API: unisex models appear
  // in the men's and women's rows too, and the newest row only holds
  // models flagged as new, newest first.
  const catalog = await fetchProducts();
  const all = catalog.products;
  const inSection = (product: Product, gender: Product['gender']) =>
    product.gender === gender || product.gender === 'UNISEX';
  // «تازه‌ترین‌ها» follows the explicit catalog order (newOrder),
  // never seed creation timestamps.
  const byNewest = [...all].sort(
    (a, b) =>
      (a.newOrder ?? Number.MAX_SAFE_INTEGER) -
      (b.newOrder ?? Number.MAX_SAFE_INTEGER),
  );
  const bestsellers = { ok: catalog.ok, products: all.filter((p) => p.isBestseller) };
  // «پیشنهاد فصل»: products whose season text names the current season
  // (the catalog uses combos like «پاییز و زمستان»), plus the all-season
  // («چهار فصل») models — the same matching rule as the products filter.
  const season = currentSeasonFa(new Date());
  const seasonal = {
    ok: catalog.ok,
    products: all.filter(
      (p) => includesFa(p.season, season) || includesFa(p.season, 'چهار فصل'),
    ),
  };
  const newest = { ok: catalog.ok, products: byNewest.filter((p) => p.isNew) };
  const men = { ok: catalog.ok, products: all.filter((p) => inSection(p, 'MEN')) };
  const women = { ok: catalog.ok, products: all.filter((p) => inSection(p, 'WOMEN')) };
  const unisex = {
    ok: catalog.ok,
    products: all.filter((p) => p.gender === 'UNISEX'),
  };
  const apiDown = !catalog.ok;
  const catalogEmpty = !apiDown && all.length === 0;

  // Homepage brand pills are ordered by how much of each house the
  // catalog actually carries (biggest houses first), not by the
  // registry order — the same counts the /brands page displays. On
  // mobile the grid shows only the first eight plus «سایر برندها»
  // (CSS), so this order also decides what a phone visitor sees.
  const brandCounts = new Map<string, number>();
  for (const product of all) {
    const page = brandPageFor(product.brand);
    if (page) brandCounts.set(page.slug, (brandCounts.get(page.slug) ?? 0) + 1);
  }
  const sortedBrands = [...BRAND_PAGES].sort(
    (a, b) => (brandCounts.get(b.slug) ?? 0) - (brandCounts.get(a.slug) ?? 0),
  );

  // Hero slider picks, from the same live catalog: the bestseller of each
  // gender, then one bestseller per season. Bestsellers win over the rest
  // of a category, and a product is not repeated across slides while an
  // unused alternative exists.
  const heroSlides: HeroSlide[] = [];
  const usedSlugs = new Set<string>();
  const pickHero = (candidates: Product[], label: string) => {
    const withPhoto = candidates.filter((p) => p.imageUrl);
    const ordered = [
      ...withPhoto.filter((p) => p.isBestseller),
      ...withPhoto.filter((p) => !p.isBestseller),
    ];
    const pick =
      ordered.find((p) => !usedSlugs.has(p.slug)) ?? ordered[0];
    if (!pick) return;
    usedSlugs.add(pick.slug);
    heroSlides.push({
      slug: pick.slug,
      nameFa: pick.nameFa,
      imageUrl: pick.imageUrl as string,
      label,
    });
  };
  pickHero(
    all.filter((p) => p.gender === 'MEN'),
    'پرفروش‌ترین رایحه‌ی مردانه',
  );
  pickHero(
    all.filter((p) => p.gender === 'WOMEN'),
    'پرفروش‌ترین رایحه‌ی زنانه',
  );
  pickHero(
    all.filter((p) => p.gender === 'UNISEX'),
    'پرفروش‌ترین رایحه‌ی یونیسکس',
  );
  for (const seasonName of ['بهار', 'تابستان', 'پاییز', 'زمستان'] as const) {
    pickHero(
      all.filter((p) => includesFa(p.season, seasonName)),
      `پرفروش‌ترین رایحه‌ی ${seasonName}`,
    );
  }

  return (
    <>
      <section className="hero">
        <HeroParticles />
        <span className="hero-halo" aria-hidden="true" />
        <div className="hero-grid">
          <div className="hero-copy">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero-logo" src="/brand/logo-full.png" alt="مزون عطر — Maison de Parfum" width={230} height={253} />
            <p className="hero-kicker">✦ کالکشن +۱۰۰ رایحه‌ی منتخب</p>
            <h1>جایی که رایحه، <span className="gold-word">امضای تو</span> می‌شود</h1>
            <p>
              گزیده‌ای از عطرهای اورجینالِ بزرگ‌ترین خانه‌های عطرسازی جهان؛ با
              بسته‌بندی‌ای شایسته‌ی هدیه و تجربه‌ای که از نخستین اسپری آغاز
              می‌شود.
            </p>
            <div className="hero-actions">
              <Link href="/products" className="btn btn-primary btn-lg">
                مشاهده کالکشن
              </Link>
              <Link href="/finder" className="btn btn-ghost btn-lg">
                یافتن رایحه‌ی من
              </Link>
            </div>
          </div>
          <div className="hero-visual">
            {heroSlides.length > 0 ? (
              <HeroSlider slides={heroSlides} />
            ) : (
              <>
                <div className="hero-arch">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/products/creed-aventus/main.jpg" alt="کرید اونتوس" width={900} height={1200} />
                </div>
                <span className="hero-product-label">کرید اونتوس — پرفروش‌ترین رایحه‌ی مردانه</span>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="brand-marquee" aria-hidden="true">
        <div className="brand-marquee-track latin-display">
          {Array.from({ length: 2 }).map((_, copy) => (
            <span key={copy}>
              CREED · DIOR · AMOUAGE · TOM FORD · CHANEL · YVES SAINT LAURENT ·
              PARFUMS DE MARLY · NISHANE · CASAMORATI · LOUIS VUITTON ·{' '}
            </span>
          ))}
        </div>
      </div>

      <section className="benefits reveal" aria-label="مزیت‌های خرید">
        <div><strong>ارسال رایگان تهران</strong><small>پرداخت هنگام تحویل</small></div>
        <div><strong>اتومایزر هدیه</strong><small>با خرید دو عطر یا بیشتر</small></div>
        <div><strong>دو حجم ۵۰ و ۱۰۰ میل</strong><small>برای هر مدل از کاتالوگ</small></div>
        <div><strong>پشتیبانی پاسخ‌گو</strong><small>واتس‌اپ، تلگرام و تماس</small></div>
      </section>

      <section className="categories" aria-label="دسته‌بندی‌ها">
        <Link href="/products?gender=MEN" className="category-card">
          <span className="category-en latin-display">FOR HIM</span>
          عطر مردانه
          <small>رایحه‌های گرم، چوبی و تازه{men.products.length > 0 ? ` · ${men.products.length.toLocaleString('fa-IR')} مدل` : ''}</small>
        </Link>
        <Link href="/products?gender=WOMEN" className="category-card">
          <span className="category-en latin-display">FOR HER</span>
          عطر زنانه
          <small>رایحه‌های گلی، شیرین و لطیف{women.products.length > 0 ? ` · ${women.products.length.toLocaleString('fa-IR')} مدل` : ''}</small>
        </Link>
        <Link href="/products?gender=UNISEX" className="category-card">
          <span className="category-en latin-display">UNISEX</span>
          عطر یونیسکس
          <small>برای همه‌ی سلیقه‌ها{unisex.products.length > 0 ? ` · ${unisex.products.length.toLocaleString('fa-IR')} مدل` : ''}</small>
        </Link>
      </section>

      <section className="brands-home reveal" aria-label="خانه‌های عطر">
        <div className="section-head">
          <h2 className="section-title">خانه‌های عطر</h2>
          <Link href="/brands" className="section-more">
            مشاهده‌ی همه
          </Link>
        </div>
        <p className="brands-home-sub">
          از دیور و شانل تا کرید و آمواج؛ هر خانه‌ی عطر، جهان و امضای خودش را
          دارد. خانه‌ی محبوب‌تان را انتخاب کنید.
        </p>
        <div className="brands-home-grid">
          {sortedBrands.map((brand) => (
            <Link
              key={brand.slug}
              href={`/brands/${brand.slug}`}
              className="brand-pill"
            >
              {brand.logo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className={
                    brand.logoWide
                      ? 'brand-pill-logo'
                      : 'brand-pill-logo brand-pill-logo-tall'
                  }
                  src={brand.logo}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                />
              )}
              {brand.nameFa}
            </Link>
          ))}
          <Link href="/brands/others" className="brand-pill">
            <span className="brand-pill-star" aria-hidden="true">
              ✦
            </span>
            سایر برندها
          </Link>
        </div>
      </section>

      <section className="gift-banner reveal" aria-label="هدیه‌ی خرید">
        <h2>با خرید دو عطر، یک اتومایزر هدیه بگیرید</h2>
        <p>
          اتومایزر هدیه به‌صورت خودکار به سبد خرید دو عطر یا بیشتر اضافه
          می‌شود.
        </p>
        <Link href="/products" className="btn btn-primary">
          انتخاب عطر
        </Link>
      </section>

      {apiDown && (
        <p className="empty-state" role="alert">
          ارتباط با سرور محصولات برقرار نشد؛ کمی بعد دوباره سر بزنید.
        </p>
      )}
      {catalogEmpty && (
        <p className="empty-state">
          محصولات به‌زودی در فروشگاه قرار می‌گیرند؛ لطفاً کمی بعد دوباره سر
          بزنید.
        </p>
      )}

      <ProductRow
        title="پرفروش‌ترین‌ها"
        href="/products?sort=bestseller"
        products={bestsellers.products}
      />
      <ProductRow
        title={`پیشنهاد ${season}`}
        href={`/products?season=${season}`}
        products={seasonal.products}
      />
      <ProductRow title="تازه‌ترین‌ها" href="/products?sort=newest" products={newest.products} />
      <ProductRow title="عطرهای مردانه" href="/products?gender=MEN" products={men.products} />
      <ProductRow title="عطرهای زنانه" href="/products?gender=WOMEN" products={women.products} />
      <ProductRow title="عطرهای یونیسکس" href="/products?gender=UNISEX" products={unisex.products} />

      <section className="finder-teaser reveal" aria-label="رایحه‌یاب">
        <h2>نمی‌دانید کدام رایحه به شما می‌آید؟</h2>
        <p>
          با پاسخ به چند پرسش کوتاه، رایحه‌یاب مزون عطر عطرهای نزدیک به
          سلیقه‌تان را پیشنهاد می‌دهد.
        </p>
        <Link href="/finder" className="btn btn-primary btn-lg">
          شروع رایحه‌یاب
        </Link>
      </section>

      <p className="traveller-strip">
        شیشه‌ی اورجینال هر عطر نیز به‌صورت سفارشی و مسافری از خارج تهیه می‌شود
        و تحویل آن حدود پانزده روز کاری زمان می‌برد.
      </p>

      <RevealOnScroll />
    </>
  );
}
