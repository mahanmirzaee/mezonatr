import type { Metadata } from 'next';
import InfoPage from '@/components/InfoPage';

export const metadata: Metadata = {
  title: 'تماس با ما',
  description:
    'نشانی، کد پستی، تلفن ثابت، شماره‌های پشتیبانی و ایمیل فروشگاه مزون عطر در تهران، شریعتی ـ سیدخندان.',
};

export default function Page() {
  return (
    <InfoPage
      title="تماس با ما"
      intro="برای پرسش درباره‌ی سفارش، انتخاب رایحه یا پیگیری خرید، از هر راهی که راحت‌ترید با ما در تماس باشید؛ پاسخ‌گوی شما هستیم."
      sections={[]}
    >
      <section className="info-section">
        <h2>نشانی فروشگاه</h2>
        <address className="contact-address">
          تهران، شریعتی ـ سیدخندان، ضلع شمال شرقی پل سیدخندان، پلاک ۱۲۹۵
          <br />
          کد پستی: <span dir="ltr">1661614193</span>
        </address>
      </section>
      <section className="info-section">
        <h2>تلفن و ایمیل</h2>
        <ul className="contact-list">
          <li>
            تلفن ثابت:{' '}
            <a href="tel:+982122866661" dir="ltr">
              021-22866661
            </a>
          </li>
          <li>
            پشتیبانی (تماس، واتس‌اپ، تلگرام و بله):{' '}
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
          </li>
          <li>
            ایمیل:{' '}
            <a href="mailto:mahanmirzaee11@gmail.com" dir="ltr">
              mahanmirzaee11@gmail.com
            </a>
          </li>
          <li>
            اینستاگرام:{' '}
            <a
              href="https://www.instagram.com/mesonatr"
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
            >
              @mesonatr
            </a>
          </li>
        </ul>
        <p>
          وضعیت سفارش‌تان را هر لحظه می‌توانید از صفحه‌ی «پیگیری سفارش» با
          شماره‌ی سفارش و کد پیگیری ببینید.
        </p>
      </section>
    </InfoPage>
  );
}
