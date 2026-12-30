'use client';

import { useEffect, useRef } from 'react';

/**
 * Gold-dust particle layer for the hero: a lightweight canvas 2D field
 * behind the hero grid. Each mote bobs slowly up and down on its own
 * sine phase with a faint sideways sway and a soft twinkle. The loop
 * pauses when the tab is hidden or the hero scrolls off-screen, and
 * under prefers-reduced-motion a single static frame is drawn instead
 * of animating. Particle counts stay small (60 desktop / 28 mobile)
 * and the device pixel ratio is capped, so the cost is negligible.
 */
export default function HeroParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    interface Particle {
      x: number;
      baseY: number;
      r: number;
      amp: number;
      speed: number;
      phase: number;
      sway: number;
      alpha: number;
    }
    let particles: Particle[] = [];
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = false;
    let inView = true;

    const build = () => {
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = w < 640 ? 28 : 60;
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        baseY: Math.random() * h,
        r: 0.8 + Math.random() * 1.9,
        amp: 14 + Math.random() * 30,
        speed: 0.15 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        sway: 6 + Math.random() * 14,
        alpha: 0.25 + Math.random() * 0.5,
      }));
    };

    const draw = (t: number) => {
      const time = t / 1000;
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        const y = p.baseY + Math.sin(time * p.speed + p.phase) * p.amp;
        const x = p.x + Math.sin(time * p.speed * 0.6 + p.phase * 1.7) * p.sway;
        const twinkle = 0.75 + 0.25 * Math.sin(time * p.speed * 2 + p.phase);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, p.r * 4);
        glow.addColorStop(0, `rgba(232, 201, 138, ${p.alpha * twinkle})`);
        glow.addColorStop(1, 'rgba(232, 201, 138, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, p.r * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 244, 214, ${Math.min(1, p.alpha * twinkle + 0.15)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = (t: number) => {
      draw(t);
      if (running) raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || reduced) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    build();
    if (reduced) {
      draw(1200); // one static frame, no motion
    } else {
      start();
    }

    const onResize = () => {
      build();
      if (reduced) draw(1200);
    };
    window.addEventListener('resize', onResize);

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        if (inView && !document.hidden) start();
        else stop();
      },
      { threshold: 0 },
    );
    io.observe(canvas);

    const onVisibility = () => {
      if (document.hidden) stop();
      else if (inView) start();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      io.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="hero-particles" aria-hidden="true" />;
}
