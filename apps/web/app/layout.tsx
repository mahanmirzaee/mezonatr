import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import BackToTop from '@/components/BackToTop';
import Header from '@/components/Header';
import PageviewBeacon from '@/components/PageviewBeacon';
import SupportWidget from '@/components/SupportWidget';
import { StoreProvider } from '@/lib/store';
// Self-hosted fonts (no CDN): Vazirmatn variable for Persian UI,
// Cormorant Garamond for the Latin brand/product-name display accents.
import '@fontsource-variable/vazirmatn';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: {
    default: 'مزون عطر | عطر و ادکلن مردانه، زنانه و یونیسکس',
    template: '%s | مزون عطر',
  },
  description:
    'فروشگاه مزون عطر؛ عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل، با ارسال در تهران و شهرستان‌ها و اتومایزر هدیه برای خرید دو عطر.',
  icons: {
    icon: '/brand/favicon.png',
    apple: '/brand/apple-touch-icon.png',
  },
  openGraph: {
    title: 'مزون عطر',
    description: 'عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل.',
    locale: 'fa_IR',
    type: 'website',
    url: '/',
    siteName: 'مزون عطر',
    images: [
      {
        url: '/brand/logo-mark.png',
        width: 420,
        height: 339,
        alt: 'مزون عطر — Maison de Parfum',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'مزون عطر',
    description: 'عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل.',
    images: ['/brand/logo-mark.png'],
  },
};

// Structured data for search engines: who the store is (Organization) and
// what the site is (WebSite, with the catalog search as its SearchAction).
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      name: 'مزون عطر',
      alternateName: 'Mezon Atr — Maison de Parfum',
      url: siteUrl,
      logo: `${siteUrl}/brand/logo-full.png`,
      // The store's own Instagram (@mesonatr — spelled with an "s",
      // confirmed by Mezon 2026-12-30). Listing it as sameAs helps
      // Google tell this store apart from an unrelated fashion
      // business that shares the «مزون عطر» name.
      sameAs: ['https://www.instagram.com/mesonatr'],
      // Site-wide default return policy (Mezon, 2026-12-30): 7-day
      // returns on sealed, unopened items; free, by mail. The product
      // pages repeat the same policy on each Offer.
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'IR',
        returnPolicyCategory:
          'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 7,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn',
      },
    },
    {
      '@type': 'WebSite',
      name: 'مزون عطر',
      alternateName: 'Mezon Atr',
      url: siteUrl,
      inLanguage: 'fa-IR',
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${siteUrl}/products?search={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <StoreProvider>
          <Header />
          <main>{children}</main>
          <footer className="site-footer">
            <div className="footer-grid">
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="footer-logo" src="/brand/logo-full.png" alt="مزون عطر — Maison de Parfum" width={190} height={209} />
                <p>
                  عطر و ادکلن مردانه، زنانه و یونیسکس در حجم‌های ۵۰ و ۱۰۰ میل،
                  با خرید دو عطر یک اتومایزر هدیه بگیرید.
                </p>
                <a
                  className="footer-social"
                  href="https://www.instagram.com/mesonatr"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span>اینستاگرام</span>
                  <span dir="ltr">@mesonatr</span>
                </a>
              </div>
              <nav aria-label="پیوندهای فروشگاه">
                <Link href="/products?gender=MEN">عطر مردانه</Link>
                <Link href="/products?gender=WOMEN">عطر زنانه</Link>
                <Link href="/products?gender=UNISEX">عطر یونیسکس</Link>
                <Link href="/finder">رایحه‌یاب</Link>
                <Link href="/track-order">پیگیری سفارش</Link>
                <Link href="/about">درباره ما</Link>
                <Link href="/contact">تماس با ما</Link>
                <Link href="/terms">قوانین و مقررات</Link>
                <Link href="/shipping">ارسال و پرداخت</Link>
                <Link href="/returns">شرایط بازگشت و مرجوعی</Link>
                <Link href="/privacy">حریم خصوصی</Link>
              </nav>
              <div className="footer-contact">
                <p className="footer-contact-title">نشانی و پشتیبانی</p>
                <address>
                  تهران، شریعتی ـ سیدخندان، ضلع شمال شرقی پل سیدخندان، پلاک
                  ۱۲۹۵
                  <br />
                  کد پستی: <span dir="ltr">1661614193</span>
                </address>
                <p>
                  تلفن ثابت:{' '}
                  <a href="tel:+982122866661" dir="ltr">
                    021-22866661
                  </a>
                </p>
                <p>
                  پشتیبانی:{' '}
                  <a href="tel:+989128125298" dir="ltr">
                    0912 812 5298
                  </a>
                  {' · '}
                  <a href="tel:+989352507750" dir="ltr">
                    0935 250 7750
                  </a>
                  {' · '}
                  <a href="tel:+989355031266" dir="ltr">
                    0935 503 1266
                  </a>
                </p>
                <p>
                  ایمیل:{' '}
                  <a href="mailto:mahanmirzaee11@gmail.com" dir="ltr">
                    mahanmirzaee11@gmail.com
                  </a>
                </p>
              </div>
              <div>
                <p>در تهران پرداخت در محل و ارسال رایگان است.</p>
                <p>
                  برای شهرستان‌ها پرداخت کارت‌به‌کارت پس از تأیید سفارش و موجودی
                  انجام می‌شود.
                </p>
                <p>
                  شیشه‌ی اورجینال هر عطر نیز به‌صورت سفارشی و مسافری از خارج
                  تهیه می‌شود و تحویل آن حدود پانزده روز کاری زمان می‌برد.
                </p>
              </div>
            </div>
          </footer>
          <SupportWidget />
          <BackToTop />
          <PageviewBeacon />
        </StoreProvider>
        <script
          type="application/ld+json"
          // Escape "<" so a value can never close the script tag early;
          // the JSON stays valid (same pattern as the product pages).
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
          }}
        />
      </body>
    </html>
  );
}
