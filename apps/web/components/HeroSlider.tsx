'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

/** One hero slide, selected on the server from the live catalog. */
export interface HeroSlide {
  slug: string;
  nameFa: string;
  imageUrl: string;
  /** e.g. «پرفروش‌ترین رایحه‌ی مردانه» — the badge reads «{nameFa} — {label}». */
  label: string;
}

const ROTATE_MS = 5000;

/**
 * Hero arch slider: crossfades between catalog picks every ~5 seconds,
 * pauses on hover/touch/focus, and links each slide to its product page.
 * The first slide stays in normal flow so the arch keeps its exact size
 * (no layout shift) while the rest stack on top of it.
 */
export default function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const archRef = useRef<HTMLDivElement>(null);
  const count = slides.length;

  useEffect(() => {
    if (count <= 1 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(
      () => setIndex((current) => (current + 1) % count),
      ROTATE_MS,
    );
    return () => clearInterval(id);
  }, [count, paused]);

  /**
   * Scroll-linked motion (the sample's «the perfume turns as you
   * scroll»): while the arch travels out of the viewport, the active
   * photo eases from a −3.5° editorial tilt through level to +3.5° and
   * drifts up a few pixels — written as CSS variables on the arch, so
   * the crossfade state machine above never re-renders for it. rAF-
   * throttled, transform-only (the transform lives in CSS), and fully
   * off under prefers-reduced-motion.
   */
  useEffect(() => {
    const el = archRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let last = Number.NaN;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) return;
      const progress = Math.min(
        1,
        Math.max(0, -rect.top / Math.max(1, rect.height)),
      );
      if (Math.abs(progress - last) < 0.002) return;
      last = progress;
      el.style.setProperty('--hero-rot', `${(-3.5 + 7 * progress).toFixed(2)}deg`);
      el.style.setProperty('--hero-shift', `${(-12 * progress).toFixed(1)}px`);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (count === 0) return null;
  const activeIndex = Math.min(index, count - 1);
  const active = slides[activeIndex];

  return (
    <>
      <div
        ref={archRef}
        className="hero-arch hero-slider"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        {slides.map((slide, i) => (
          <Link
            key={slide.slug}
            href={`/products/${slide.slug}`}
            className={`hero-slide${i === activeIndex ? ' is-active' : ''}`}
            aria-hidden={i !== activeIndex}
            tabIndex={i === activeIndex ? 0 : -1}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.imageUrl}
              alt={slide.nameFa}
              width={900}
              height={1200}
              loading={i === 0 ? 'eager' : 'lazy'}
            />
          </Link>
        ))}
        {count > 1 && (
          <div className="hero-dots" aria-label="انتخاب اسلاید">
            {slides.map((slide, i) => (
              <button
                key={slide.slug}
                type="button"
                className={`hero-dot${i === activeIndex ? ' is-active' : ''}`}
                aria-label={`${slide.nameFa} — ${slide.label}`}
                aria-current={i === activeIndex}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        )}
      </div>
      <span className="hero-product-label">
        {active.nameFa} — {active.label}
      </span>
    </>
  );
}
