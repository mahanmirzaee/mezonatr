import type { Metadata } from 'next';
import CompareClient from '@/components/CompareClient';

export const metadata: Metadata = {
  title: 'مقایسه‌ی عطرها',
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">مقایسه‌ی عطرها</h1>
      <CompareClient />
    </>
  );
}
