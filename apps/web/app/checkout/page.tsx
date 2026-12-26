import type { Metadata } from 'next';
import CheckoutClient from '@/components/CheckoutClient';

export const metadata: Metadata = {
  title: 'ثبت سفارش',
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">ثبت سفارش</h1>
      <CheckoutClient />
    </>
  );
}
