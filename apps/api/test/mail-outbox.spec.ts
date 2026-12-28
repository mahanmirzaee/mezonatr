import {
  MailOutboxService,
  OUTBOX_MAX_ROUNDS,
  type EmailOutboxRow,
} from '../src/notifications/mail-outbox.service';
import type { MailProvider } from '../src/notifications/mail-provider';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Persist-then-send: a queued order email survives failure/restart and
 * is retried until delivered; it is never silently dropped.
 */
function setup(mailEnabled = true, sendImpl?: () => Promise<void>) {
  const rows: EmailOutboxRow[] = [
    {
      id: 'outbox-1',
      orderId: 'order-1',
      subject: 'سفارش تازه',
      text: 'متن سفارش',
      status: 'PENDING',
      attempts: 0,
      lastError: null,
      nextAttemptAt: new Date(0),
      sentAt: null,
    },
  ];
  const prisma = {
    emailOutbox: {
      create: jest.fn(),
      findMany: jest.fn(
        async ({ where }: { where: { status: string; nextAttemptAt?: { lte: Date } } }) =>
          rows.filter(
            (row) =>
              row.status === where.status &&
              (!where.nextAttemptAt || row.nextAttemptAt <= where.nextAttemptAt.lte),
          ),
      ),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; status: string };
          data: Partial<EmailOutboxRow>;
        }) => {
          const row = rows.find((r) => r.id === where.id && r.status === where.status);
          if (!row) return { count: 0 };
          Object.assign(row, data);
          return { count: 1 };
        },
      ),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<EmailOutboxRow>;
        }) => {
          const row = rows.find((r) => r.id === where.id)!;
          Object.assign(row, data);
          return row;
        },
      ),
    },
  };
  const sent: { to: string; subject: string; text: string }[] = [];
  const mail: MailProvider = {
    name: mailEnabled ? 'smtp' : 'disabled',
    enabled: mailEnabled,
    sendOrderNotification: jest.fn(async () => undefined),
    sendEmail: jest.fn(async (email) => {
      if (sendImpl) await sendImpl();
      sent.push(email);
    }),
  };
  const service = new MailOutboxService(
    prisma as unknown as PrismaService,
    mail,
  );
  return { service, rows, sent };
}

describe('mail outbox (persist-then-send)', () => {
  const OLD_ENV = process.env.ORDER_NOTIFY_EMAIL;
  beforeEach(() => {
    process.env.ORDER_NOTIFY_EMAIL = 'owner@example.com';
  });
  afterAll(() => {
    process.env.ORDER_NOTIFY_EMAIL = OLD_ENV;
  });

  it('delivers a pending row and marks it SENT', async () => {
    const { service, rows, sent } = setup();
    await expect(service.processPending(new Date())).resolves.toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('owner@example.com');
    expect(rows[0].status).toBe('SENT');
    expect(rows[0].sentAt).not.toBeNull();
  });

  it('keeps the row PENDING with a future retry time when sending fails', async () => {
    const now = new Date();
    const { service, rows } = setup(true, async () => {
      throw new Error('SMTP down');
    });
    await expect(service.processPending(now)).resolves.toBe(0);
    expect(rows[0].status).toBe('PENDING');
    expect(rows[0].attempts).toBe(1);
    expect(rows[0].lastError).toContain('SMTP down');
    expect(rows[0].nextAttemptAt.getTime()).toBeGreaterThan(now.getTime());
  });

  it('reclaims a row left SENDING by a crashed process and delivers it', async () => {
    const { service, rows, sent } = setup();
    rows[0].status = 'SENDING';
    await expect(service.processPending(new Date())).resolves.toBe(1);
    expect(sent).toHaveLength(1);
    expect(rows[0].status).toBe('SENT');
  });

  it('marks FAILED only after the maximum rounds, never silently', async () => {
    const { service, rows } = setup(true, async () => {
      throw new Error('SMTP down');
    });
    rows[0].attempts = OUTBOX_MAX_ROUNDS - 1;
    await service.processPending(new Date());
    expect(rows[0].status).toBe('FAILED');
    expect(rows[0].attempts).toBe(OUTBOX_MAX_ROUNDS);
  });

  it('does nothing while mail is disabled; rows wait for configuration', async () => {
    const { service, rows, sent } = setup(false);
    await expect(service.processPending(new Date())).resolves.toBe(0);
    expect(sent).toHaveLength(0);
    expect(rows[0].status).toBe('PENDING');
  });
});
