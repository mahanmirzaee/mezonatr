import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * First-party visitor analytics for the admin panel — real counts from
 * the shop's own PageView rows, never estimates or third-party data.
 *
 * Privacy shape (deliberate): a pageview is a random session id the
 * browser keeps in sessionStorage (per tab session) plus the path.
 * No IP address, no user agent, no fingerprinting is stored, so a
 * «visitor» here means one browsing session, which the admin UI says.
 *
 * Windows use Tehran wall-clock days, like the sales stats: «today»
 * starts at Tehran midnight. Iran has had no DST since 2022, so
 * Tehran midnight is a fixed +03:30 offset.
 */
const TEHRAN_OFFSET = '+03:30';
const ONLINE_WINDOW_MS = 5 * 60_000;
const RETENTION_MS = 90 * 86_400_000;

/** Tehran calendar day (YYYY-MM-DD) containing the given instant. */
export function tehranDayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** UTC instant of Tehran midnight at the start of a Tehran day key. */
export function tehranMidnightUtc(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00${TEHRAN_OFFSET}`);
}

/** Start (UTC) of the Tehran day `daysAgo` days before `now`'s day. */
export function tehranWindowStart(now: Date, daysAgo: number): Date {
  const dayMs = 86_400_000;
  const startToday = tehranMidnightUtc(tehranDayKey(now)).getTime();
  return new Date(startToday - daysAgo * dayMs);
}

export interface AnalyticsWindow {
  visitors: number;
  pageviews: number;
}

export interface AnalyticsSummary {
  onlineNow: number;
  today: AnalyticsWindow;
  last7Days: AnalyticsWindow;
  last30Days: AnalyticsWindow;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Record one pageview. Cleanup of rows past the 90-day retention is
   * opportunistic (about 1 in 100 writes) so no cron is needed at this
   * scale; a cleanup failure never fails the pageview itself.
   */
  async record(sessionId: string, path: string): Promise<void> {
    await this.prisma.pageView.create({ data: { sessionId, path } });
    if (Math.random() < 0.01) {
      void this.prisma.pageView
        .deleteMany({
          where: { createdAt: { lt: new Date(Date.now() - RETENTION_MS) } },
        })
        .catch(() => undefined);
    }
  }

  private async window(since: Date): Promise<AnalyticsWindow> {
    const where = { createdAt: { gte: since } };
    const [pageviews, sessions] = await Promise.all([
      this.prisma.pageView.count({ where }),
      this.prisma.pageView.findMany({
        where,
        distinct: ['sessionId'],
        select: { sessionId: true },
      }),
    ]);
    return { visitors: sessions.length, pageviews };
  }

  async summary(now: Date = new Date()): Promise<AnalyticsSummary> {
    const [onlineRows, today, last7Days, last30Days] = await Promise.all([
      this.prisma.pageView.findMany({
        where: { createdAt: { gte: new Date(now.getTime() - ONLINE_WINDOW_MS) } },
        distinct: ['sessionId'],
        select: { sessionId: true },
      }),
      this.window(tehranWindowStart(now, 0)),
      this.window(tehranWindowStart(now, 6)),
      this.window(tehranWindowStart(now, 29)),
    ]);
    return {
      onlineNow: onlineRows.length,
      today,
      last7Days,
      last30Days,
    };
  }
}
