'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { API_URL, formatNumber, formatPrice } from '@/lib/api';
import { useStore } from '@/lib/store';
import AuthForm from './AuthForm';

interface OrderResponse {
  id?: string;
  totalToman?: number;
  giftAtomizer?: boolean;
  isGift?: boolean;
  orderNumber?: string;
  trackingCode?: string;
  message?: string | string[];
}

export default function CheckoutClient() {
  const { cart, cartCount, cartSubtotal, clearCart, session, ready } = useStore();
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [giftRecipientName, setGiftRecipientName] = useState('');
  const [giftRecipientPhone, setGiftRecipientPhone] = useState('');
  const [giftRecipientCity, setGiftRecipientCity] = useState('');
  const [giftRecipientAddress, setGiftRecipientAddress] = useState('');
  const [giftMessage, setGiftMessage] = useState('');
  const [giftShowSenderName, setGiftShowSenderName] = useState(true);
  const [discountCode, setDiscountCode] = useState('');
  // A code only counts once «اعمال کد» has validated it against the
  // API; the applied snapshot (code + تومان value for THIS basket) is
  // what the summary shows and what the order submits. Editing the
  // input clears it, so a stale validation can never ride along.
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountToman: number;
  } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<OrderResponse | null>(null);

  const isTehran = city.trim() === 'تهران';
  // No manual gift toggle anymore: the pack was chosen per item on the
  // product page, so the gift section appears exactly when the cart
  // holds at least one gift-pack line.
  const hasGiftItems = cart.some((item) => item.packType === 'GIFT');

  if (!ready) return <p className="empty-state">در حال بارگذاری…</p>;

  if (done) {
    return (
      <div className="empty-state success-box">
        <h2>سفارش شما ثبت شد</h2>
        <p>
          سفارش با موفقیت ثبت شد و برای تأیید موجودی و هماهنگی ارسال با شما تماس
          می‌گیریم.
        </p>
        {typeof done.totalToman === 'number' && (
          <p>
            مبلغ سفارش: <strong>{formatPrice(done.totalToman)}</strong>
          </p>
        )}
        {done.giftAtomizer && <p>اتومایزر هدیه همراه سفارش شما ارسال می‌شود.</p>}
        {done.isGift && (
          <p>این سفارش با پک هدیه و بدون فاکتور و قیمت برای گیرنده ارسال می‌شود.</p>
        )}
        {done.orderNumber && done.trackingCode && (
          <div className="note-box track-keep">
            <p>
              شماره‌ی سفارش: <strong dir="ltr">{done.orderNumber}</strong>
            </p>
            <p>
              کد رهگیری: <strong dir="ltr">{done.trackingCode}</strong>
            </p>
            <p>
              این دو را نگه دارید؛ با آن‌ها و ایمیلی که هنگام ثبت سفارش
              دادید، هر لحظه می‌توانید وضعیت سفارش را ببینید.
            </p>
            <Link href="/track-order" className="btn btn-ghost">
              پیگیری سفارش
            </Link>
          </div>
        )}
        <p>
          {isTehran
            ? 'پرداخت هنگام تحویل در محل انجام می‌شود و ارسال در تهران رایگان است.'
            : 'پس از تأیید سفارش، مبلغ را کارت‌به‌کارت پرداخت می‌کنید.'}
        </p>
        <Link href="/products" className="btn btn-primary">
          ادامه‌ی خرید
        </Link>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="empty-state">
        <p>سبد خرید شما خالی است و سفارشی برای ثبت وجود ندارد.</p>
        <Link href="/products" className="btn btn-primary">
          مشاهده‌ی محصولات
        </Link>
      </div>
    );
  }

  async function applyCoupon() {
    const code = discountCode.trim();
    setCouponMessage(null);
    setCouponError(null);
    if (!code) {
      setCouponError('کد تخفیف را وارد کنید.');
      return;
    }
    setCouponBusy(true);
    try {
      const res = await fetch(`${API_URL}/orders/validate-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotalToman: cartSubtotal }),
      });
      const data = (await res.json().catch(() => null)) as {
        code?: string;
        discountToman?: number;
        message?: string | string[];
      } | null;
      if (!res.ok || typeof data?.discountToman !== 'number') {
        const message = Array.isArray(data?.message)
          ? data.message.join('، ')
          : data?.message;
        setCouponError(message ?? 'کد تخفیف معتبر نیست.');
        return;
      }
      setAppliedCoupon({ code: data.code ?? code, discountToman: data.discountToman });
      setCouponMessage(
        `کد تخفیف اعمال شد: ${formatPrice(data.discountToman)} از سفارش شما کم می‌شود.`,
      );
    } catch {
      setCouponError('ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.');
    } finally {
      setCouponBusy(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/orders`, {
        method: 'POST',
        // The session rides in the httpOnly cookie; no token in page code.
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          customerName: customerName.trim(),
          phone: phone.trim(),
          city: city.trim(),
          address: address.trim(),
          ...(appliedCoupon ? { discountCode: appliedCoupon.code } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(hasGiftItems
            ? {
                giftRecipientName: giftRecipientName.trim(),
                giftRecipientPhone: giftRecipientPhone.trim(),
                giftRecipientCity: giftRecipientCity.trim(),
                giftRecipientAddress: giftRecipientAddress.trim(),
                ...(giftMessage.trim() ? { giftMessage: giftMessage.trim() } : {}),
                giftShowSenderName,
              }
            : {}),
          items: cart.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            packType: item.packType,
          })),
        }),
      });
      const data = (await res.json().catch(() => null)) as OrderResponse | null;
      if (!res.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join('، ')
          : data?.message;
        setError(message ?? 'ثبت سفارش انجام نشد؛ دوباره تلاش کنید.');
        return;
      }
      setDone(data ?? {});
      clearCart();
    } catch {
      setError('ارتباط با سرور برقرار نشد؛ سفارش ثبت نشده است، دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cart-layout">
      <div>
        {!session && (
          <div className="note-box auth-teaser">
            <p>
              ثبت سفارش بدون حساب هم ممکن است؛ اگر حساب دارید، وارد شوید تا
              سفارش به حساب شما وصل شود.
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowAuth((value) => !value)}
            >
              {showAuth ? 'بستن فرم ورود' : 'ورود یا ثبت‌نام'}
            </button>
            {showAuth && <AuthForm onDone={() => setShowAuth(false)} />}
          </div>
        )}
        {session && (
          <p className="note-box">
            سفارش با حساب {session.user.email ?? 'شما'} ثبت می‌شود.
          </p>
        )}
        <form className="form-card" onSubmit={onSubmit}>
          <label className="field">
            نام و نام خانوادگی
            <input
              required
              maxLength={80}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              autoComplete="name"
            />
          </label>
          <label className="field">
            شماره‌ی موبایل
            <input
              required
              dir="ltr"
              inputMode="tel"
              pattern="09[0-9]{9}"
              title="شماره‌ی موبایل یازده رقمی با ۰۹ شروع می‌شود"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="tel"
              placeholder="09123456789"
            />
          </label>
          <label className="field">
            ایمیل (اختیاری، برای پیگیری سفارش)
            <input
              type="email"
              dir="ltr"
              maxLength={120}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="name@example.com"
            />
            <small>با این ایمیل و کد رهگیری، بعداً وضعیت سفارش را پیگیری می‌کنید.</small>
          </label>
          <label className="field">
            شهر
            <input
              required
              maxLength={60}
              value={city}
              onChange={(event) => setCity(event.target.value)}
              autoComplete="address-level2"
              placeholder="مثلاً تهران"
            />
          </label>
          {city.trim() && (
            <p className="note-box" role="status">
              {isTehran
                ? 'برای تهران پرداخت در محل است و ارسال رایگان انجام می‌شود.'
                : 'برای شهرستان‌ها پس از تأیید سفارش و موجودی، پرداخت کارت‌به‌کارت انجام می‌شود.'}
            </p>
          )}
          <label className="field">
            نشانی کامل
            <textarea
              required
              maxLength={500}
              rows={3}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              autoComplete="street-address"
            />
          </label>
          {hasGiftItems && (
            <div className="gift-pack-box">
              <p className="gift-pack-title">مشخصات گیرنده‌ی هدیه 🎁</p>
              <small>
                در سبد شما قلم‌هایی با پک کادویی هست؛ این مشخصات برای همان
                قلم‌هاست و هدیه با پک کادویی و بدون فاکتور و قیمت، مستقیم
                برای گیرنده ارسال می‌شود — بدون هزینه‌ی اضافه.
              </small>
              <div className="gift-pack-fields">
                <label className="field">
                  نام گیرنده‌ی هدیه
                  <input
                    required
                    maxLength={80}
                    value={giftRecipientName}
                    onChange={(event) => setGiftRecipientName(event.target.value)}
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  موبایل گیرنده
                  <input
                    required
                    dir="ltr"
                    inputMode="tel"
                    pattern="09[0-9]{9}"
                    title="شماره‌ی موبایل یازده رقمی با ۰۹ شروع می‌شود"
                    value={giftRecipientPhone}
                    onChange={(event) => setGiftRecipientPhone(event.target.value)}
                    autoComplete="off"
                    placeholder="09123456789"
                  />
                </label>
                <label className="field">
                  شهر گیرنده
                  <input
                    required
                    maxLength={60}
                    value={giftRecipientCity}
                    onChange={(event) => setGiftRecipientCity(event.target.value)}
                    autoComplete="off"
                    placeholder="مثلاً شیراز"
                  />
                </label>
                <label className="field">
                  نشانی کامل گیرنده
                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={giftRecipientAddress}
                    onChange={(event) => setGiftRecipientAddress(event.target.value)}
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  پیام کارت هدیه (اختیاری)
                  <textarea
                    maxLength={500}
                    rows={2}
                    value={giftMessage}
                    onChange={(event) => setGiftMessage(event.target.value)}
                    placeholder="متنی که روی کارت هدیه نوشته می‌شود"
                  />
                </label>
                <label className="remember-me">
                  <input
                    type="checkbox"
                    checked={giftShowSenderName}
                    onChange={(event) => setGiftShowSenderName(event.target.checked)}
                  />
                  اسم من برای گیرنده آورده شود
                </label>
                {!giftShowSenderName && (
                  <small>هدیه ناشناس ارسال می‌شود؛ نام شما روی کارت و بسته نمی‌آید.</small>
                )}
              </div>
            </div>
          )}
          <div className="field">
            <label htmlFor="checkout-discount-code">کد تخفیف (اختیاری)</label>
            <span className="coupon-row">
              <input
                id="checkout-discount-code"
                maxLength={40}
                dir="ltr"
                value={discountCode}
                onChange={(event) => {
                  setDiscountCode(event.target.value);
                  setAppliedCoupon(null);
                  setCouponMessage(null);
                  setCouponError(null);
                }}
                placeholder="OFF10"
              />
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void applyCoupon()}
                disabled={couponBusy}
              >
                {couponBusy ? 'در حال بررسی…' : 'اعمال کد'}
              </button>
            </span>
            {couponMessage && (
              <small className="form-ok" role="status">
                {couponMessage}
              </small>
            )}
            {couponError && (
              <small className="form-error" role="alert">
                {couponError}
              </small>
            )}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'در حال ثبت سفارش…' : 'ثبت سفارش'}
          </button>
        </form>
      </div>
      <aside className="summary-card">
        <h2>خلاصه‌ی سفارش</h2>
        {cart.map((item) => (
          <p key={`${item.variantId}:${item.packType}`} className="summary-row">
            <span>
              {item.nameFa} · {formatNumber(item.volumeMl)} میل ×{' '}
              {formatNumber(item.quantity)}
              {item.packType === 'GIFT' ? ' · 🎁 پک کادویی' : ''}
            </span>
            <span>{formatPrice(item.priceToman * item.quantity)}</span>
          </p>
        ))}
        {cartCount >= 2 && (
          <p className="summary-row gift-text">
            <span>اتومایزر هدیه</span>
            <span>رایگان</span>
          </p>
        )}
        {appliedCoupon && (
          <>
            <p className="summary-row">
              <span>جمع سبد</span>
              <span>{formatPrice(cartSubtotal)}</span>
            </p>
            <p className="summary-row gift-text">
              <span>تخفیف کد «{appliedCoupon.code}»</span>
              <span>− {formatPrice(appliedCoupon.discountToman)}</span>
            </p>
          </>
        )}
        <p className="summary-row summary-total">
          <span>{appliedCoupon ? 'مبلغ قابل پرداخت' : 'جمع سبد'}</span>
          <span>
            {formatPrice(cartSubtotal - (appliedCoupon?.discountToman ?? 0))}
          </span>
        </p>
        <p className="summary-note">
          {isTehran
            ? 'ارسال در تهران رایگان و پرداخت در محل است.'
            : 'هزینه‌ی ارسال شهرستان پس از تأیید سفارش اعلام می‌شود.'}
        </p>
      </aside>
    </div>
  );
}
