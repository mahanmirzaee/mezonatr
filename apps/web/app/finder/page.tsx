import type { Metadata } from 'next';
import FinderClient from '@/components/FinderClient';

export const metadata: Metadata = {
  title: 'رایحه‌یاب',
  description:
    'رایحه‌یاب مزون عطر؛ با پاسخ به چند سؤال کوتاه درباره‌ی سلیقه و فصل، عطر مناسب شما از میان عطرهای مردانه، زنانه و یونیسکس پیشنهاد می‌شود.',
  alternates: { canonical: '/finder' },
  openGraph: {
    title: 'رایحه‌یاب | مزون عطر',
    description:
      'با چند سؤال کوتاه، عطر مناسب سلیقه‌ی شما از میان عطرهای مردانه، زنانه و یونیسکس پیشنهاد می‌شود.',
    locale: 'fa_IR',
    type: 'website',
  },
};

export default function Page() {
  return (
    <>
      <h1 className="section-title">رایحه‌یاب</h1>
      <FinderClient />
    </>
  );
}
