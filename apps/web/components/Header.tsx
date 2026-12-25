import Link from 'next/link';

export default function Header() {
  return (
    <header className="site-header">
      <Link href="/" className="logo">
        مزون عطر
      </Link>
      <nav aria-label="دسته‌بندی‌ها">
        <Link href="/products?gender=MEN">عطر مردانه</Link>
        <Link href="/products?gender=WOMEN">عطر زنانه</Link>
        <Link href="/products?gender=UNISEX">یونیسکس</Link>
        <Link href="/products">همه‌ی محصولات</Link>
      </nav>
    </header>
  );
}
