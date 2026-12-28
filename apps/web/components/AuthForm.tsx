'use client';

/**
 * Login/register with two methods shown honestly:
 * - Email + password: fully working (with forgot-password by emailed code).
 * - Mobile number (SMS code): shown but DISABLED until the SMS panel
 *   exists — it never pretends to send a code.
 */

import { useState, type FormEvent } from 'react';
import { API_URL } from '@/lib/api';
import { useStore } from '@/lib/store';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

export default function AuthForm({ onDone }: { onDone?: () => void }) {
  const { login, register, resetPassword } = useStore();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  async function requestResetCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setError(data?.message ?? 'درخواست انجام نشد؛ دوباره تلاش کنید.');
        return;
      }
      setNotice(
        data?.message ??
          'اگر حسابی با این ایمیل وجود داشته باشد، کد بازیابی ارسال شد.',
      );
      setMode('reset');
    } catch {
      setError('ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (mode === 'forgot') {
      await requestResetCode(event);
      return;
    }
    setBusy(true);
    setError(null);
    const failure =
      mode === 'login'
        ? await login(email.trim(), password, rememberMe)
        : mode === 'register'
          ? await register(email.trim(), password, name, rememberMe)
          : await resetPassword(email.trim(), code.trim(), password);
    setBusy(false);
    if (failure) setError(failure);
    else onDone?.();
  }

  const submitLabel =
    mode === 'login'
      ? 'ورود به حساب'
      : mode === 'register'
        ? 'ساخت حساب'
        : mode === 'forgot'
          ? 'ارسال کد بازیابی'
          : 'تعیین رمز تازه و ورود';

  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="tabs" role="tablist" aria-label="روش ورود">
        <button
          type="button"
          role="tab"
          aria-selected={true}
          className="tab active"
        >
          ورود با ایمیل
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={false}
          className="tab"
          disabled
          title="ورود با شماره موبایل به‌زودی فعال می‌شود"
        >
          ورود با شماره موبایل
        </button>
      </div>
      <p className="summary-note">
        ورود با شماره موبایل به‌زودی فعال می‌شود؛ فعلاً با ایمیل وارد شوید.
      </p>

      {(mode === 'login' || mode === 'register') && (
        <div className="tabs" role="tablist" aria-label="ورود یا ثبت‌نام">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'tab active' : 'tab'}
            onClick={() => switchMode('login')}
          >
            ورود
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'tab active' : 'tab'}
            onClick={() => switchMode('register')}
          >
            ثبت‌نام
          </button>
        </div>
      )}

      {mode === 'register' && (
        <label className="field">
          نام و نام خانوادگی
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            placeholder="مثلاً علی رضایی"
          />
        </label>
      )}

      <label className="field">
        ایمیل
        <input
          type="email"
          dir="ltr"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          placeholder="name@example.com"
        />
      </label>

      {mode === 'reset' && (
        <label className="field">
          کد بازیابی ارسال‌شده به ایمیل
          <input
            dir="ltr"
            inputMode="numeric"
            required
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="one-time-code"
            placeholder="123456"
          />
          <small>کد شش‌رقمی پانزده دقیقه اعتبار دارد.</small>
        </label>
      )}

      {mode !== 'forgot' && (
        <label className="field">
          {mode === 'reset' ? 'رمز عبور تازه' : 'رمز عبور'}
          <span className="password-field">
            <input
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              required
              minLength={mode === 'login' ? 1 : 8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((value) => !value)}
              aria-pressed={showPassword}
            >
              {showPassword ? 'پنهان' : 'نمایش'}
            </button>
          </span>
          {mode !== 'login' && <small>دست‌کم هشت نویسه باشد.</small>}
        </label>
      )}

      {(mode === 'login' || mode === 'register') && (
        <label className="remember-me">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(event) => setRememberMe(event.target.checked)}
          />
          مرا به خاطر بسپار
          <small>با این گزینه سی روز وارد حساب می‌مانید؛ بدون آن، با بستن مرورگر خارج می‌شوید.</small>
        </label>
      )}

      {notice && (
        <p className="form-ok" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'در حال انجام…' : submitLabel}
      </button>

      {mode === 'login' && (
        <button
          type="button"
          className="auth-forgot-link"
          onClick={() => switchMode('forgot')}
        >
          رمز عبور را فراموش کرده‌ام
        </button>
      )}
      {(mode === 'forgot' || mode === 'reset') && (
        <button
          type="button"
          className="btn btn-ghost btn-block"
          onClick={() => switchMode('login')}
        >
          بازگشت به ورود
        </button>
      )}
    </form>
  );
}
