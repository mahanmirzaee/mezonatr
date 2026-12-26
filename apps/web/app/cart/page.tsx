import type { Metadata } from 'next';
import CartClient from '@/components/CartClient';

export const metadata: Metadata = {
  title: 'سبد خرید',
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">سبد خرید</h1>
      <CartClient />
    </>
  );
}
