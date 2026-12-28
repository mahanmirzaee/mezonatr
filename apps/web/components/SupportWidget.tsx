'use client';

/**
 * Floating support button, present on every page. Opens a small panel
 * with the shop's support numbers and per-number messenger links:
 * WhatsApp (wa.me), Telegram (t.me/+98…) and a call link for Bale —
 * Bale has no confirmed public phone-number link format (its public
 * links use a username), so the Bale button dials the number instead
 * of guessing a URL that may not open the right chat.
 */

import { useEffect, useState } from 'react';

const SUPPORT_NUMBERS = [
  { international: '989128125298', display: '۰۹۱۲ ۸۱۲ ۵۲۹۸' },
  { international: '989352507750', display: '۰۹۳۵ ۲۵۰ ۷۷۵۰' },
  { international: '989355031266', display: '۰۹۳۵ ۵۰۳ ۱۲۶۶' },
] as const;

export default function SupportWidget() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="support-widget">
      {open && (
        <section
          className="support-panel"
          role="dialog"
          aria-label="پشتیبانی مزون عطر"
        >
          <div className="support-panel-head">
            <h2>پشتیبانی مزون عطر</h2>
            <button
              type="button"
              className="support-close"
              onClick={() => setOpen(false)}
              aria-label="بستن پشتیبانی"
            >
              ×
            </button>
          </div>
          <p className="support-panel-note">
            برای پرسش درباره‌ی سفارش یا انتخاب رایحه، در واتس‌اپ، تلگرام یا
            بله پیام بدهید یا تماس بگیرید.
          </p>
          <ul className="support-list">
            {SUPPORT_NUMBERS.map((number) => (
              <li key={number.international} className="support-item">
                <a
                  className="support-number"
                  href={`tel:+${number.international}`}
                  dir="ltr"
                >
                  {number.display}
                </a>
                <div className="support-links">
                  <a
                    href={`https://wa.me/${number.international}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    واتس‌اپ
                  </a>
                  <a
                    href={`https://t.me/+${number.international}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    تلگرام
                  </a>
                  <a href={`tel:+${number.international}`}>بله / تماس</a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button
        type="button"
        className="support-button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? 'بستن پشتیبانی' : 'باز کردن پشتیبانی'}
      >
        <span aria-hidden="true">💬</span>
        پشتیبانی
      </button>
    </div>
  );
}
