import type { Metadata } from 'next';
import AccountClient from '@/components/AccountClient';

export const metadata: Metadata = {
  title: 'حساب کاربری',
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">حساب کاربری</h1>
      <AccountClient />
    </>
  );
}
