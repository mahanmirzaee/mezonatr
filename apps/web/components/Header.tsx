'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { formatNumber } from '@/lib/api';
import { useStore } from '@/lib/store';

// Opening-festival announcement: shown in the desktop topbar and, on
// mobile (where the topbar is hidden), as a slim strip under the header.
const OPENING_BANNER =
  '🎉 جشنواره‌ی افتتاحیه‌ی مزون عطر — پک کادویی رایگان + ارسال رایگان + اتومایزر هدیه با خرید دو عطر';

export default function Header() {
  const router = useRouter();
  const { cartCount, wishlist, compare, session } = useStore();
  const [term, setTerm] = useState('');
  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Mobile menu: closes on Escape (returning focus to the button), on a
  // tap/click anywhere outside the header, and when the viewport grows
  // past the mobile breakpoint where the panel layout no longer applies.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onResize = () => {
      if (window.innerWidth > 768) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

  function onSearch(event: FormEvent) {
    event.preventDefault();
    const query = term.trim();
    router.push(query ? `/products?search=${encodeURIComponent(query)}` : '/products');
  }

  function onNavClick(event: MouseEvent) {
    if ((event.target as HTMLElement).closest('a')) setMenuOpen(false);
  }

  const headerClass = [
    'site-header',
    compact ? 'compact' : '',
    menuOpen ? 'menu-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
    <header ref={headerRef} className={headerClass}>
      <p className="topbar">{OPENING_BANNER}</p>
      <div className="header-top">
        <button
          ref={menuButtonRef}
          type="button"
          className="header-menu-button"
          aria-expanded={menuOpen}
          aria-controls="header-nav"
          aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
        </button>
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
      <nav
        id="header-nav"
        className="header-nav"
        aria-label="دسته‌بندی‌ها"
        onClick={onNavClick}
      >
        <Link href="/products?gender=MEN">مردانه</Link>
        <Link href="/products?gender=WOMEN">زنانه</Link>
        <Link href="/products?gender=UNISEX">یونیسکس</Link>
        <Link href="/products">همه‌ی محصولات</Link>
        <Link href="/brands">برندها</Link>
        <Link href="/finder" className="nav-highlight">رایحه‌یاب</Link>
      </nav>
    </header>
    {/* Mobile-only strip in normal flow after the sticky header, so it
        scrolls away and never grows the header. Hidden on desktop. */}
    <p className="opening-strip">{OPENING_BANNER}</p>
    </>
  );
}
