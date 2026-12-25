import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { fetchProducts } from '@/lib/api';

export default async function HomePage() {
  const { products, usingFallback } = await fetchProducts();
  const featured = products.slice(0, 8);

  return (
    <>
      <section className="hero">
        <h1>مزون عطر</h1>
        <p>
          عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل؛
          با خرید دو عطر، یک اتومایزر هدیه بگیرید.
        </p>
        <Link href="/products" className="hero-cta">
          مشاهده‌ی محصولات
        </Link>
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
          یونیسکس
          <small>برای همه‌ی سلیقه‌ها</small>
        </Link>
      </section>

      {usingFallback && (
        <p className="dev-banner">
          حالت نمایشی توسعه: سرور محصولات هنوز کاتالوگ واقعی ندارد و این کارت‌ها نمونه‌اند.
        </p>
      )}

      <h2 className="section-title">منتخب مزون عطر</h2>
      <section className="grid" aria-label="محصولات منتخب">
        {featured.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </section>
    </>
  );
}
