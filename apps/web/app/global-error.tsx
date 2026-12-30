'use client';

// Last-resort boundary: if the root layout itself fails, this file
// replaces it, so it cannot rely on globals.css or the layout's fonts.
// Everything is inline and self-contained, in the same deep-green/gold
// identity as components/BrandScreen, with honest copy and a retry.
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background:
            'linear-gradient(168deg, #071f1a 0%, #0d2f2a 42%, #0a2420 78%, #061713 100%)',
          color: '#f3e5c3',
          fontFamily: 'Tahoma, system-ui, sans-serif',
          textAlign: 'center',
          padding: '2rem 1rem',
          boxSizing: 'border-box',
        }}
      >
        <main>
          <p
            style={{
              fontSize: '2rem',
              fontWeight: 800,
              color: '#fff8e8',
              margin: '0 0 0.25rem',
            }}
          >
            مزون عطر
          </p>
          <p
            style={{
              letterSpacing: '0.35em',
              fontSize: '0.7rem',
              color: '#b08a3c',
              margin: '0 0 2rem',
            }}
          >
            MAISON DE PARFUM
          </p>
          <h1 style={{ fontSize: '1.3rem', margin: '0 0 0.75rem' }}>
            مشکلی پیش آمد
          </h1>
          <p style={{ lineHeight: 2, margin: '0 auto 1.75rem', maxWidth: 420 }}>
            در حال آماده‌سازی تجربه‌ای درخور شما هستیم؛ چند لحظه دیگر
            دوباره تلاش کنید.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              background: '#b08a3c',
              color: '#0a2420',
              border: 'none',
              borderRadius: 999,
              padding: '0.7rem 2rem',
              fontSize: '1rem',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            تلاش دوباره
          </button>
        </main>
      </body>
    </html>
  );
}
