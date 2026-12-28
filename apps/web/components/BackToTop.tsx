'use client';

import { useEffect, useState } from 'react';

/**
 * Floating «بازگشت به بالا»: fixed at the bottom-LEFT, opposite the
 * support widget (bottom-right), so the two never overlap. It renders
 * in place (visibility toggles, no mount/unmount), so showing and
 * hiding it never shifts the page layout.
 */
export default function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      type="button"
      className={visible ? 'back-to-top visible' : 'back-to-top'}
      aria-label="بازگشت به بالا"
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      ↑
    </button>
  );
}
