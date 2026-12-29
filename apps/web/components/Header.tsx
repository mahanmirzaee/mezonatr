'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { formatNumber } from '@/lib/api';
import { useStore } from '@/lib/store';

export default function Header() {
  const router = useRouter();
  const { cartCount, wishlist, compare, session } = useStore();
  const [term, setTerm] = useState('');
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function onSearch(event: FormEvent) {
    event.preventDefault();
    const query = term.trim();
    router.push(query ? `/products?search=${encodeURIComponent(query)}` : '/products');
  }

  return (
    <header className={compact ? 'site-header compact' : 'site-header'}>
      <p className="topbar">ارسال رایگان و پرداخت هنگام تحویل در تهران · با خرید دو عطر، اتومایزر هدیه بگیرید</p>
      <div className="header-top">
        <Link href="/" className="brand" aria-label="مزون عطر، صفحه‌ی اصلی">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-mark" src="/brand/logo-mark.png" alt="" width={84} height={68} />
          <span className="brand-text">
            <span className="logo">مزون عطر</span>
            <span className="brand-latin latin-display">MAISON DE PARFUM</span>
          </span>
        </Link>
        <form className="header-search" onSubmit={onSearch} role="search">
          <label className="sr-only" htmlFor="header-search-input">
            جست‌وجوی عطر
          </label>
          <input
            id="header-search-input"
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="نام عطر یا برند را جست‌وجو کنید…"
          />
          <button type="submit">جست‌وجو</button>
        </form>
        <div className="header-actions">
          <Link href="/wishlist" className="header-action header-action-secondary" aria-label="علاقه‌مندی‌ها">
            <span aria-hidden="true">♡</span>
            <span className="header-action-label">علاقه‌مندی‌ها</span>
            {wishlist.length > 0 && (
              <span className="count-badge">{formatNumber(wishlist.length)}</span>
            )}
          </Link>
          <Link href="/compare" className="header-action header-action-secondary" aria-label="مقایسه">
            <span aria-hidden="true">⇄</span>
            <span className="header-action-label">مقایسه</span>
            {compare.length > 0 && (
              <span className="count-badge">{formatNumber(compare.length)}</span>
            )}
          </Link>
          <Link href="/cart" className="header-action" aria-label="سبد خرید">
            <span aria-hidden="true">🛍</span>
            <span className="header-action-label">سبد خرید</span>
            {cartCount > 0 && (
              <span className="count-badge">{formatNumber(cartCount)}</span>
            )}
          </Link>
          <Link href="/account" className="header-action">
            <span aria-hidden="true">👤</span>
            <span className="header-action-label">
              {session
                ? session.user.name?.trim()
                  ? `خوش آمدی ${session.user.name.trim().split(' ')[0]} جان`
                  : 'خوش آمدی جان'
                : 'ورود'}
            </span>
          </Link>
        </div>
      </div>
      <nav className="header-nav" aria-label="دسته‌بندی‌ها">
        <Link href="/products?gender=MEN">مردانه</Link>
        <Link href="/products?gender=WOMEN">زنانه</Link>
        <Link href="/products?gender=UNISEX">یونیسکس</Link>
        <Link href="/products">همه‌ی محصولات</Link>
        <Link href="/finder" className="nav-highlight">رایحه‌یاب</Link>
      </nav>
    </header>
  );
}
