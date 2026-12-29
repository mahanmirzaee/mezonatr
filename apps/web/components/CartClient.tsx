'use client';

import Link from 'next/link';
import { formatNumber, formatPrice } from '@/lib/api';
import { useStore } from '@/lib/store';

export default function CartClient() {
  const { cart, cartCount, cartSubtotal, setQuantity, removeFromCart, ready } =
    useStore();

  if (!ready) return <p className="empty-state">سبد خرید در حال بارگذاری است…</p>;
  if (cart.length === 0) {
    return (
      <div className="empty-state">
        <p>سبد خرید شما خالی است.</p>
        <Link href="/products" className="btn btn-primary">
          مشاهده‌ی محصولات
        </Link>
      </div>
    );
  }

  return (
    <div className="cart-layout">
      <ul className="cart-list">
        {cart.map((item) => (
          <li key={`${item.variantId}:${item.packType}`} className="cart-item">
            <Link href={`/products/${item.slug}`} className="cart-thumb">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt={item.nameFa} loading="lazy" />
              ) : (
                <span className="card-placeholder" aria-hidden="true">
                  {item.brand}
                </span>
              )}
            </Link>
            <div className="cart-item-info">
              <Link href={`/products/${item.slug}`} className="cart-item-name">
                {item.nameFa}
              </Link>
              <p className="card-brand">
                {item.brand} · {formatNumber(item.volumeMl)} میل
              </p>
              <p>
                {item.packType === 'GIFT' ? (
                  <span className="pack-badge pack-badge-gift">🎁 پک کادویی</span>
                ) : (
                  <span className="pack-badge">پک معمولی</span>
                )}
              </p>
              <p className="cart-item-price">{formatPrice(item.priceToman)}</p>
            </div>
            <div className="qty" aria-label="تعداد">
              <button
                type="button"
                onClick={() => setQuantity(item.variantId, item.packType, item.quantity - 1)}
                aria-label="کم کردن تعداد"
              >
                −
              </button>
              <span>{formatNumber(item.quantity)}</span>
              <button
                type="button"
                onClick={() => setQuantity(item.variantId, item.packType, item.quantity + 1)}
                aria-label="زیاد کردن تعداد"
              >
                +
              </button>
            </div>
            <p className="cart-line-total">
              {formatPrice(item.priceToman * item.quantity)}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => removeFromCart(item.variantId, item.packType)}
            >
              حذف
            </button>
          </li>
        ))}
        {cartCount >= 2 && (
          <li className="cart-item gift-line">
            <div className="cart-item-info">
              <p className="cart-item-name">اتومایزر هدیه</p>
              <p className="card-brand">هدیه‌ی خرید دو عطر یا بیشتر</p>
            </div>
            <p className="cart-line-total">رایگان</p>
          </li>
        )}
      </ul>
      <aside className="summary-card">
        <h2>خلاصه‌ی سبد</h2>
        <p className="summary-row">
          <span>تعداد عطرها</span>
          <span>{formatNumber(cartCount)} عدد</span>
        </p>
        {cartCount >= 2 ? (
          <p className="summary-row gift-text">
            <span>اتومایزر هدیه</span>
            <span>رایگان</span>
          </p>
        ) : (
          <p className="summary-note">
            با افزودن یک عطر دیگر، یک اتومایزر هدیه می‌گیرید.
          </p>
        )}
        <p className="summary-row summary-total">
          <span>جمع سبد</span>
          <span>{formatPrice(cartSubtotal)}</span>
        </p>
        <p className="summary-note">
          هزینه‌ی ارسال در مرحله‌ی ثبت سفارش مشخص می‌شود؛ ارسال در تهران رایگان
          است.
        </p>
        <Link href="/checkout" className="btn btn-primary btn-block">
          ادامه و ثبت سفارش
        </Link>
        <Link href="/products" className="btn btn-ghost btn-block">
          ادامه‌ی خرید
        </Link>
      </aside>
    </div>
  );
}
