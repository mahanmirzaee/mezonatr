'use client';

import { useState, type FormEvent } from 'react';
import { useStore } from '@/lib/store';

/** Email login/register. SMS OTP joins later, once the SMS panel exists. */
export default function AuthForm({ onDone }: { onDone?: () => void }) {
  const { login, register } = useStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const failure =
      mode === 'login'
        ? await login(email.trim(), password)
        : await register(email.trim(), password, name);
    setBusy(false);
    if (failure) setError(failure);
    else onDone?.();
  }

  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="tabs" role="tablist" aria-label="ورود یا ثبت‌نام">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={mode === 'login' ? 'tab active' : 'tab'}
          onClick={() => setMode('login')}
        >
          ورود
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={mode === 'register' ? 'tab active' : 'tab'}
          onClick={() => setMode('register')}
        >
          ثبت‌نام
        </button>
      </div>
      {mode === 'register' && (
        <label className="field">
          نام و نام خانوادگی
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            maxLength={80}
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
      <label className="field">
        رمز عبور
        <input
          type="password"
          dir="ltr"
          required
          minLength={mode === 'register' ? 8 : 1}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
        {mode === 'register' && <small>دست‌کم هشت نویسه باشد.</small>}
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'در حال انجام…' : mode === 'login' ? 'ورود به حساب' : 'ساخت حساب'}
      </button>
    </form>
  );
}
