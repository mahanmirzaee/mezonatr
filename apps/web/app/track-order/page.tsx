import type { Metadata } from 'next';
import TrackOrderClient from '@/components/TrackOrderClient';

export const metadata: Metadata = {
  title: 'پیگیری سفارش',
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">پیگیری سفارش</h1>
      <TrackOrderClient />
    </>
  );
}
