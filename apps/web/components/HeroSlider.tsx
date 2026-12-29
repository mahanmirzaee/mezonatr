'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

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

  if (count === 0) return null;
  const activeIndex = Math.min(index, count - 1);
  const active = slides[activeIndex];

  return (
    <>
      <div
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
