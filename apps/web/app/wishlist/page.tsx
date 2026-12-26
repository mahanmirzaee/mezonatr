import type { Metadata } from 'next';
import WishlistClient from '@/components/WishlistClient';

export const metadata: Metadata = {
  title: 'علاقه‌مندی‌ها',
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">علاقه‌مندی‌ها</h1>
      <WishlistClient />
    </>
  );
}
