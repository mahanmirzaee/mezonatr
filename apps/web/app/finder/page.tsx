import type { Metadata } from 'next';
import FinderClient from '@/components/FinderClient';

export const metadata: Metadata = {
  title: 'رایحه‌یاب',
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">رایحه‌یاب</h1>
      <FinderClient />
    </>
  );
}
