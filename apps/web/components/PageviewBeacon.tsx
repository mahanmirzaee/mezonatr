'use client';

/**
 * First-party pageview beacon for the admin visitor analytics.
 *
 * Sends exactly two things per route view: the path, and a random
 * session id kept in sessionStorage (one per tab session, gone when
 * the tab closes). No IP, no user agent, no fingerprinting — the API
 * stores only these two fields. Admin pages are skipped so the
 * owner's own panel visits never inflate the shop's numbers.
 * Failures are swallowed: analytics must never disturb shopping.
 */

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { API_URL } from '@/lib/api';

const SESSION_KEY = 'mezonatr-analytics-session';

function sessionId(): string | null {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID().replaceAll('-', '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
    window.sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return null;
  }
}

export default function PageviewBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return;
    const id = sessionId();
    if (!id) return;
    void fetch(`${API_URL}/analytics/pageview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: id, path: pathname }),
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
