'use client';

import { useEffect } from 'react';

/**
 * Homepage scroll reveals driven by IntersectionObserver.
 *
 * The stylesheet's `.reveal` sections animate through the CSS
 * scroll-timeline where a browser supports it; this component gives
 * every browser the same treatment and extends it to the section
 * heads, the first cards of each product row and the category cards,
 * with a light stagger. While it is active it sets `io-reveal` on
 * <html>, which disables the CSS-driven reveal so nothing animates
 * twice.
 *
 * Safety rules: the hidden state (`.reveal-io`) is only ever added
 * here, from JS, so content is fully visible when JS or
 * IntersectionObserver is unavailable; under prefers-reduced-motion
 * nothing is hidden or animated at all; and once an element has
 * revealed, its reveal classes are removed again so hover transforms
 * and the row layout behave exactly as before.
 *
 * Mobile/touch runs in a lite mode: per-card reveals (up to six
 * staggered cards per row, across six rows) made vertical scrolling
 * hitch on mid-range phones — dozens of simultaneous transform/opacity
 * transitions over large photos. On small screens or touch devices
 * only the section heads and the whole non-row sections reveal; cards
 * and category cards render static. Desktop behavior is unchanged.
 */
export default function RevealOnScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;
    const root = document.querySelector('main');
    if (!root) return;

    document.documentElement.classList.add('io-reveal');

    const lite =
      window.matchMedia('(max-width: 768px)').matches ||
      window.matchMedia('(hover: none)').matches;

    const targets: HTMLElement[] = [];
    const add = (el: HTMLElement, delay: number) => {
      el.classList.add('reveal-io');
      if (delay > 0) el.style.transitionDelay = `${delay}ms`;
      targets.push(el);
    };

    root.querySelectorAll<HTMLElement>('.reveal').forEach((section) => {
      if (section.classList.contains('home-section')) {
        // Product rows: reveal the head, then the first cards with a
        // stagger. Later cards sit off the row's visible edge; leaving
        // them untouched keeps them visible however the row is scrolled.
        const head = section.querySelector<HTMLElement>('.section-head');
        if (head) add(head, 0);
        if (!lite) {
          section
            .querySelectorAll<HTMLElement>('.row-scroll .card')
            .forEach((card, i) => {
              if (i < 6) add(card, i * 70);
            });
        }
      } else {
        add(section, 0);
      }
    });
    if (!lite) {
      root
        .querySelectorAll<HTMLElement>('.categories .category-card')
        .forEach((card, i) => add(card, i * 90));
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          el.classList.add('is-inview');
          io.unobserve(el);
          const delay = Number.parseInt(el.style.transitionDelay || '0', 10) || 0;
          window.setTimeout(() => {
            el.classList.remove('reveal-io', 'is-inview');
            el.style.transitionDelay = '';
          }, 800 + delay);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    targets.forEach((el) => io.observe(el));

    return () => {
      io.disconnect();
      document.documentElement.classList.remove('io-reveal');
      targets.forEach((el) => {
        el.classList.remove('reveal-io', 'is-inview');
        el.style.transitionDelay = '';
      });
    };
  }, []);

  return null;
}
