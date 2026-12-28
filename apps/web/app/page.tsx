import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { fetchProducts, type Product } from '@/lib/api';

// Always render against the live catalog (prices/stock change in admin).
export const dynamic = 'force-dynamic';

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
  const newest = { ok: catalog.ok, products: byNewest.filter((p) => p.isNew) };
  const men = { ok: catalog.ok, products: all.filter((p) => inSection(p, 'MEN')) };
  const women = { ok: catalog.ok, products: all.filter((p) => inSection(p, 'WOMEN')) };
  const unisex = {
    ok: catalog.ok,
    products: all.filter((p) => p.gender === 'UNISEX'),
  };
  const apiDown = !catalog.ok;
  const catalogEmpty = !apiDown && all.length === 0;

  return (
    <>
      <section className="hero">
        <p className="hero-kicker">کالکشن عطر و ادکلن</p>
        <h1>مزون عطر</h1>
        <p>
          عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل؛ رایحه‌ی
          دلخواهتان را با رایحه‌یاب پیدا کنید.
        </p>
        <div className="hero-actions">
          <Link href="/products" className="btn btn-primary btn-lg">
            مشاهده‌ی محصولات
          </Link>
          <Link href="/finder" className="btn btn-ghost btn-lg">
            رایحه‌یاب
          </Link>
        </div>
      </section>

      <section className="categories" aria-label="دسته‌بندی‌ها">
        <Link href="/products?gender=MEN" className="category-card">
          عطر مردانه
          <small>رایحه‌های گرم، چوبی و تازه</small>
        </Link>
        <Link href="/products?gender=WOMEN" className="category-card">
          عطر زنانه
          <small>رایحه‌های گلی، شیرین و لطیف</small>
        </Link>
        <Link href="/products?gender=UNISEX" className="category-card">
          عطر یونیسکس
          <small>برای همه‌ی سلیقه‌ها</small>
        </Link>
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
    </>
  );
}
