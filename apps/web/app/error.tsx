'use client';

import Link from 'next/link';
import BrandScreen from '@/components/BrandScreen';

// Route-level error boundary: an honest, branded apology with a retry,
// never a stack trace or a raw framework error page.
export default function Error({ reset }: { reset: () => void }) {
  return (
    <BrandScreen title="مشکلی پیش آمد">
      <p>
        در حال آماده‌سازی تجربه‌ای درخور شما هستیم؛ چند لحظه دیگر دوباره
        تلاش کنید.
      </p>
      <div className="brand-screen-actions">
        <button
          type="button"
          className="btn-primary"
          onClick={() => reset()}
        >
          تلاش دوباره
        </button>
        <Link className="btn-ghost brand-screen-ghost" href="/">
          بازگشت به خانه
        </Link>
      </div>
    </BrandScreen>
  );
}
