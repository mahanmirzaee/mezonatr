import Link from 'next/link';
import BrandScreen from '@/components/BrandScreen';

// Branded 404: the visitor stays inside the store's world and gets a
// way back, instead of the framework's default "404" page.
export default function NotFound() {
  return (
    <BrandScreen title="این صفحه را پیدا نکردیم">
      <p>
        ممکن است این نشانی جابه‌جا شده باشد؛ به خانه برگردید یا میان
        عطرها جست‌وجو کنید.
      </p>
      <div className="brand-screen-actions">
        <Link className="btn-primary" href="/products">
          مشاهده‌ی عطرها
        </Link>
        <Link className="btn-ghost brand-screen-ghost" href="/">
          بازگشت به خانه
        </Link>
      </div>
    </BrandScreen>
  );
}
