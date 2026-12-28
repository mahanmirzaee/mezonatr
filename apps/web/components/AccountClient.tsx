'use client';

import Link from 'next/link';
import { useStore } from '@/lib/store';
import AuthForm from './AuthForm';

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
          سفارش‌ها پس از ثبت با تماس تلفنی تأیید می‌شوند و وضعیت آن‌ها را از
          همان تماس پیگیری می‌کنید.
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
    </div>
  );
}
