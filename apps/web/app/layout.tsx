import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Header from '@/components/Header';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: {
    default: 'مزون عطر | عطر و ادکلن مردانه، زنانه و یونیسکس',
    template: '%s | مزون عطر',
  },
  description:
    'فروشگاه مزون عطر؛ عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل، با ارسال در تهران و شهرستان‌ها.',
  openGraph: {
    title: 'مزون عطر',
    description: 'عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل.',
    locale: 'fa_IR',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <Header />
        <main>{children}</main>
        <footer className="site-footer">
          <p>مزون عطر — تهران: پرداخت در محل · شهرستان: کارت‌به‌کارت پس از تأیید سفارش</p>
          <p>با خرید دو عطر، یک اتومایزر هدیه بگیرید.</p>
        </footer>
      </body>
    </html>
  );
}
