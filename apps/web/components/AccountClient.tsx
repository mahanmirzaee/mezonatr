'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { API_URL, formatNumber, formatPrice } from '@/lib/api';
import { useStore } from '@/lib/store';
import AuthForm from './AuthForm';

type OrderStatus =
  | 'PENDING' | 'AWAITING_CARD_PAYMENT' | 'PAID' | 'CONFIRMED'
  | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'در انتظار تأیید',
  AWAITING_CARD_PAYMENT: 'در انتظار کارت‌به‌کارت',
  PAID: 'پرداخت‌شده',
  CONFIRMED: 'تأییدشده',
  SHIPPED: 'ارسال‌شده',
  DELIVERED: 'تحویل‌شده',
  CANCELLED: 'لغوشده',
};

interface MyOrder {
  id: string;
  orderNumber: string;
  trackingCode: string;
  status: OrderStatus;
  createdAt: string;
  totalToman: number;
  giftAtomizer: boolean;
  items: {
    nameFa: string;
    volumeMl: number;
    quantity: number;
    packType: 'REGULAR' | 'GIFT';
    unitPriceToman: number;
  }[];
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch { /* clipboard unavailable */ }
      }}
    >
      {copied ? 'کپی شد ✓' : label}
    </button>
  );
}

function MyOrders() {
  const [orders, setOrders] = useState<MyOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/orders/mine`, { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) throw new Error('سفارش‌ها بارگذاری نشدند');
        setOrders((await res.json()) as MyOrder[]);
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'خطا در بارگذاری سفارش‌ها'),
      );
  }, []);

  return (
    <section className="my-orders" aria-label="سفارش‌های من">
      <h2>سفارش‌های من</h2>
      {!orders && !error && <p className="empty-state">در حال بارگذاری سفارش‌ها…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {orders && orders.length === 0 && (
        <p className="empty-state">هنوز سفارشی با این حساب یا ایمیل ثبت نشده است.</p>
      )}
      {(orders ?? []).map((order) => (
        <article key={order.id} className="my-order-card">
          <header>
            <span className={`status-pill status-${order.status.toLowerCase()}`}>
              {STATUS_LABEL[order.status]}
            </span>
            <time>{new Date(order.createdAt).toLocaleDateString('fa-IR')}</time>
          </header>
          <ul>
            {order.items.map((item, index) => (
              <li key={index}>
                {item.nameFa} · {formatNumber(item.volumeMl)} میل × {formatNumber(item.quantity)}
                {item.packType === 'GIFT' ? ' · 🎁 پک کادویی' : ''}
                {' — '}{formatPrice(item.unitPriceToman * item.quantity)}
              </li>
            ))}
            {order.giftAtomizer && <li>اتومایزر هدیه</li>}
          </ul>
          <p className="my-order-total">مبلغ کل: <strong>{formatPrice(order.totalToman)}</strong></p>
          <p>شماره‌ی سفارش: <span dir="ltr">{order.orderNumber}</span></p>
          <p>کد رهگیری: <span dir="ltr">{order.trackingCode}</span></p>
          <p className="summary-note">
            برای بررسی آنلاین وضعیت سفارش، از لینک زیر وارد شوید و شماره‌ی سفارش و
            کد رهگیری را وارد کنید.
          </p>
          <div className="detail-toggles">
            <Link href="/track-order" className="btn btn-primary btn-small">
              بررسی آنلاین وضعیت سفارش
            </Link>
            <CopyButton value={order.orderNumber} label="کپی شماره‌ی سفارش" />
            <CopyButton value={order.trackingCode} label="کپی کد رهگیری" />
          </div>
        </article>
      ))}
    </section>
  );
}

export default function AccountClient() {
  const { session, logout, ready } = useStore();
  if (!ready) return <p className="empty-state">در حال بارگذاری…</p>;

  if (!session) {
    return (
      <div className="auth-scene">
        <span className="auth-arch auth-arch-start" aria-hidden="true" />
        <span className="auth-arch auth-arch-end" aria-hidden="true" />
        <div className="narrow auth-card-wrap">
          <p className="auth-brand-line latin-display" aria-hidden="true">
            MAISON DE PARFUM
          </p>
          <p className="page-intro">
            با ایمیل وارد حساب شوید یا حساب تازه بسازید؛ خرید بدون حساب هم ممکن
            است.
          </p>
          <AuthForm />
        </div>
      </div>
    );
  }

  return (
    <div className="narrow">
      <div className="form-card">
        <h2>
          {session.user.name?.trim()
            ? `خوش آمدی ${session.user.name.trim().split(' ')[0]} جان`
            : 'خوش آمدی جان'}
        </h2>
        {session.user.name && <p>نام: {session.user.name}</p>}
        {session.user.email && (
          <p>
            ایمیل: <span dir="ltr">{session.user.email}</span>
          </p>
        )}
        {session.user.phone && <p>شماره‌ی موبایل: {session.user.phone}</p>}
        <p className="summary-note">
          سفارش‌هایتان در بخش «سفارش‌های من» همین صفحه دیده می‌شوند و وضعیت هر
          سفارش همان‌جا مشخص است.
        </p>
        <div className="detail-toggles">
          {session.user.role === 'ADMIN' && (
            <Link href="/admin" className="btn btn-primary">
              پنل مدیریت
            </Link>
          )}
          <Link href="/cart" className="btn btn-ghost">
            سبد خرید
          </Link>
          <Link href="/wishlist" className="btn btn-ghost">
            علاقه‌مندی‌ها
          </Link>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            خروج از حساب
          </button>
        </div>
      </div>
      <MyOrders />
    </div>
  );
}
