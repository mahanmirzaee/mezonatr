import type { ReactNode } from 'react';

// Shared branded full-screen panel used by the loading, error and
// not-found states, so a customer never meets a raw browser error page:
// deep-green / gold identity, the store wordmark, a gentle gold shimmer
// and drifting gold dust. Purely presentational (no hooks), so it works
// in both server components (loading / not-found) and the client error
// boundary. All animation lives in globals.css (.brand-screen*) and is
// disabled under prefers-reduced-motion.
export default function BrandScreen({
  title,
  children,
  loading = false,
}: {
  title?: string;
  children?: ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="brand-screen" role={loading ? 'status' : undefined}>
      <div className="brand-screen-particles" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="brand-screen-logo"
        src="/brand/logo-mark.png"
        alt="مزون عطر — Maison de Parfum"
        width={132}
        height={107}
      />
      <p className="brand-screen-wordmark">مزون عطر</p>
      <p className="brand-screen-latin latin-display">MAISON DE PARFUM</p>
      {loading ? (
        <>
          <div className="brand-screen-shimmer" aria-hidden="true" />
          <p className="brand-screen-tagline">
            جایی که رایحه، امضای تو می‌شود
          </p>
        </>
      ) : (
        <>
          {title ? <h1 className="brand-screen-title">{title}</h1> : null}
          <div className="brand-screen-body">{children}</div>
        </>
      )}
    </div>
  );
}
