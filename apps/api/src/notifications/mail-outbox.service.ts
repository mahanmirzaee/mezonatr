import { Inject, Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildOrderEmailSubject,
  buildOrderEmailText,
  MAIL_PROVIDER,
  type MailProvider,
  type OrderNotification,
} from './mail-provider';

/**
 * Persist-then-send for the owner order-notification email.
 *
 * The outbox row is written in the SAME database transaction as the
 * order (see OrdersService), then delivery is attempted. If the server
 * stops mid-send, the row stays PENDING/SENDING in the database and is
 * retried on the next startup — the notification can no longer be lost
 * silently. Each delivery round uses the mail provider's own retries;
 * failed rounds are rescheduled with growing delays and finally marked
 * FAILED (visible in the database, logged loudly) instead of vanishing.
 *
 * While mail is disabled the rows simply wait: once SMTP is configured,
 * queued notifications are delivered on startup. The recipient is read
 * from ORDER_NOTIFY_EMAIL at send time for exactly that reason.
 */

export type EmailOutboxStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED';

export interface EmailOutboxRow {
  id: string;
  orderId: string;
  subject: string;
  text: string;
  status: EmailOutboxStatus;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: Date;
  sentAt: Date | null;
}

/**
 * Narrow structural view of the Prisma delegate. The generated client on
 * some machines lags the schema (engine download), so the new tables are
 * accessed through this interface; after `prisma generate` the real
 * delegate satisfies it unchanged.
 */
export interface EmailOutboxDelegate {
  create(args: {
    data: { orderId: string; subject: string; text: string };
  }): Promise<EmailOutboxRow>;
  findMany(args: {
    where: { status: EmailOutboxStatus; nextAttemptAt?: { lte: Date } };
    orderBy: { createdAt: 'asc' };
    take: number;
  }): Promise<EmailOutboxRow[]>;
  updateMany(args: {
    where: { id: string; status: EmailOutboxStatus };
    data: Partial<EmailOutboxRow>;
  }): Promise<{ count: number }>;
  update(args: {
    where: { id: string };
    data: Partial<EmailOutboxRow>;
  }): Promise<EmailOutboxRow>;
}

export function emailOutboxDelegate(client: unknown): EmailOutboxDelegate {
  return (client as { emailOutbox: EmailOutboxDelegate }).emailOutbox;
}

/** Delivery rounds before a row is marked FAILED (each round retries in-provider). */
export const OUTBOX_MAX_ROUNDS = 6;
/** Delay before round 2..6: 1m, 5m, 15m, 1h, 6h. */
export const OUTBOX_RETRY_DELAYS_MS = [60_000, 300_000, 900_000, 3_600_000, 21_600_000];

@Injectable()
export class MailOutboxService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(MAIL_PROVIDER)
    private readonly mail?: MailProvider,
  ) {}

  /** Outbox row data for an order notification (written inside the order tx). */
  static rowFor(order: OrderNotification): {
    orderId: string;
    subject: string;
    text: string;
  } {
    return {
      orderId: order.orderId,
      subject: buildOrderEmailSubject(order),
      text: buildOrderEmailText(order),
    };
  }

  onModuleInit(): void {
    // Fire-and-forget: startup must not wait on SMTP. Rows left PENDING
    // (or SENDING by a crashed process) are retried here.
    void this.processPending().catch((error: unknown) => {
      console.error('[mail-outbox] Startup delivery sweep failed:', error);
    });
  }

  /**
   * Deliver every due PENDING row (and reclaim SENDING rows, which can
   * only mean a previous process died mid-send on this single instance).
   * Returns how many rows were sent.
   */
  async processPending(now: Date = new Date()): Promise<number> {
    if (!this.mail?.enabled) return 0;
    const delegate = emailOutboxDelegate(this.prisma);
    // Reclaim rows a crashed process left in SENDING.
    const stuck = await delegate.findMany({
      where: { status: 'SENDING' },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    for (const row of stuck) {
      await delegate.updateMany({
        where: { id: row.id, status: 'SENDING' },
        data: { status: 'PENDING', nextAttemptAt: now },
      });
    }
    const due = await delegate.findMany({
      where: { status: 'PENDING', nextAttemptAt: { lte: now } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    let sent = 0;
    for (const row of due) {
      if (await this.deliver(row, now)) sent += 1;
    }
    return sent;
  }

  /** Attempt one row now (used right after an order is created). */
  async processOrder(orderId: string, now: Date = new Date()): Promise<boolean> {
    if (!this.mail?.enabled) return false;
    const delegate = emailOutboxDelegate(this.prisma);
    const rows = await delegate.findMany({
      where: { status: 'PENDING', nextAttemptAt: { lte: now } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    const row = rows.find((candidate) => candidate.orderId === orderId);
    if (!row) return false;
    return this.deliver(row, now);
  }

  private async deliver(row: EmailOutboxRow, now: Date): Promise<boolean> {
    const delegate = emailOutboxDelegate(this.prisma);
    // Claim the row so a concurrent sweep cannot send it twice.
    const claimed = await delegate.updateMany({
      where: { id: row.id, status: 'PENDING' },
      data: { status: 'SENDING' },
    });
    if (claimed.count !== 1) return false;

    const to = process.env.ORDER_NOTIFY_EMAIL;
    try {
      if (!to) throw new Error('ORDER_NOTIFY_EMAIL is not configured');
      await this.mail!.sendEmail({ to, subject: row.subject, text: row.text });
      await delegate.update({
        where: { id: row.id },
        data: { status: 'SENT', sentAt: now, lastError: null },
      });
      return true;
    } catch (error) {
      const attempts = row.attempts + 1;
      const message = error instanceof Error ? error.message : String(error);
      if (attempts >= OUTBOX_MAX_ROUNDS) {
        await delegate.update({
          where: { id: row.id },
          data: { status: 'FAILED', attempts, lastError: message },
        });
        console.error(
          `[mail-outbox] Order ${row.orderId} notification FAILED permanently after ${attempts} rounds: ${message}`,
        );
      } else {
        const delay = OUTBOX_RETRY_DELAYS_MS[attempts - 1] ?? OUTBOX_RETRY_DELAYS_MS.at(-1)!;
        await delegate.update({
          where: { id: row.id },
          data: {
            status: 'PENDING',
            attempts,
            lastError: message,
            nextAttemptAt: new Date(now.getTime() + delay),
          },
        });
        console.warn(
          `[mail-outbox] Order ${row.orderId} notification round ${attempts} failed, will retry: ${message}`,
        );
      }
      return false;
    }
  }
}
