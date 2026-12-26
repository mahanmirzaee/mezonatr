import type { Metadata } from 'next';
import AdminClient from '@/components/AdminClient';

export const metadata: Metadata = {
  title: 'پنل مدیریت',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <>
      <h1 className="page-title">پنل مدیریت فروشگاه</h1>
      <AdminClient />
    </>
  );
}
