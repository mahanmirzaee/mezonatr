import { promises as dns } from 'node:dns';
import * as nodemailer from 'nodemailer';

/**
 * Order-notification mail boundary (same pattern as the SMS provider).
 *
 * Until Mahan configures SMTP, the only active provider is the disabled
 * one: it logs the notification instead of pretending an email was sent.
 * To go live, set MAIL_PROVIDER=smtp plus SMTP_* and ORDER_NOTIFY_EMAIL
 * in apps/api/.env (see .env.example); no code changes are needed.
 */
export interface OrderNotification {
  orderId: string;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  paymentMethod: string;
  totalToman: number;
  giftAtomizer: boolean;
  // Gift pack (optional; absent/false for ordinary orders). When isGift
  // is set, the recipient fields are the shipping destination and the
  // parcel is packed without invoice/prices.
  isGift?: boolean;
  giftRecipientName?: string | null;
  giftRecipientPhone?: string | null;
  giftRecipientCity?: string | null;
  giftRecipientAddress?: string | null;
  giftMessage?: string | null;
  // false = anonymous gift: the sender's name must not reach the card
  // or the parcel (see the gift block in buildOrderEmailText).
  giftShowSenderName?: boolean;
  lines: {
    nameFa: string;
    volumeMl: number;
    quantity: number;
    unitPriceToman: number;
    /** Pack chosen per line on the product page; GIFT lines are marked
     *  in the item list so packing cannot mix the packs up. */
    packType?: 'REGULAR' | 'GIFT';
  }[];
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
}

export interface MailProvider {
  readonly name: string;
  readonly enabled: boolean;
  sendOrderNotification(order: OrderNotification): Promise<void>;
  /** Generic send (password-reset codes, outbox delivery). */
  sendEmail(email: OutgoingEmail): Promise<void>;
}

export const MAIL_PROVIDER = Symbol('MAIL_PROVIDER');

function formatToman(value: number): string {
  return `${value.toLocaleString('fa-IR')} تومان`;
}

/** Plain-text body of the new-order email to the shop owner. */
export function buildOrderEmailText(order: OrderNotification): string {
  const lines = order.lines.map(
    (line) =>
      `- ${line.nameFa} (${line.volumeMl} میل) × ${line.quantity} — ${formatToman(line.unitPriceToman * line.quantity)}${line.packType === 'GIFT' ? ' — 🎁 پک کادویی' : ''}`,
  );
  // Gift block: packing instructions for the owner. For an anonymous
  // gift the sender is named ONLY as «ناشناس» here — the buyer's name
  // must not be presented as the card sender, or staff could write it
  // on the card by mistake.
  const giftBlock = order.isGift
    ? [
        '',
        '🎁 این سفارش هدیه است — پک هدیه، بدون فاکتور و قیمت',
        `گیرنده: ${order.giftRecipientName ?? ''}`,
        `موبایل گیرنده: ${order.giftRecipientPhone ?? ''}`,
        `شهر گیرنده: ${order.giftRecipientCity ?? ''}`,
        `نشانی گیرنده: ${order.giftRecipientAddress ?? ''}`,
        order.giftMessage ? `پیام کارت هدیه: ${order.giftMessage}` : '',
        order.giftShowSenderName === false
          ? 'فرستنده روی کارت: ناشناس (نام خریدار روی کارت و بسته نوشته نشود)'
          : `فرستنده روی کارت: ${order.customerName}`,
      ]
    : [];
  return [
    'سفارش تازه‌ای در فروشگاه مزون عطر ثبت شد.',
    '',
    `مشتری: ${order.customerName}`,
    `موبایل: ${order.phone}`,
    `شهر: ${order.city}`,
    `نشانی: ${order.address}`,
    `روش پرداخت: ${order.paymentMethod}`,
    '',
    'اقلام سفارش:',
    ...lines,
    order.giftAtomizer ? 'هدیه: اتومایزر' : '',
    ...giftBlock,
    '',
    `مبلغ کل: ${formatToman(order.totalToman)}`,
    `شناسه‌ی سفارش: ${order.orderId}`,
  ]
    .filter((line) => line !== '')
    .join('\n');
}

export function buildOrderEmailSubject(order: OrderNotification): string {
  return `سفارش تازه — ${order.customerName} — ${formatToman(order.totalToman)}`;
}

export class DisabledMailProvider implements MailProvider {
  readonly name = 'disabled';
  readonly enabled = false;

  async sendEmail(email: OutgoingEmail): Promise<void> {
    // Honest no-op, same as below: never pretend an email was sent.
    console.log(
      `[mail:disabled] Email to ${email.to} ("${email.subject}") not sent — mail is not configured yet.`,
    );
  }

  async sendOrderNotification(order: OrderNotification): Promise<void> {
    // Honest no-op: the order flow must never depend on mail, and a
    // notification that was not sent must not look like one that was.
    console.log(
      `[mail:disabled] New order ${order.orderId} (${formatToman(order.totalToman)}) — email notification is not configured yet.`,
    );
  }
}

const MAIL_MAX_ATTEMPTS = 3;
/** Delay before attempt 2 and 3 (increasing backoff). */
const MAIL_RETRY_DELAYS_MS = [1_000, 3_000];


export type HostLookup = (
  hostname: string,
) => Promise<{ address: string; family: number }>;

/**
 * Build SMTP transport options, resolving the host through the operating
 * system's resolver (dns.lookup / getaddrinfo) and connecting to the
 * resolved IPv4 address.
 *
 * Why: on Mahan's laptop (2026-12-28) nodemailer's internal c-ares DNS
 * path timed out on every attempt ("DNS lookup for smtp.gmail.com timed
 * out") behind the Happ VPN, while dns.lookup for the same host answered
 * instantly. Connecting by IP skips the broken path; tls.servername keeps
 * certificate validation checking the real hostname, so this is not a
 * security downgrade. If the system lookup fails, fall back to the
 * hostname so normal servers behave exactly as before.
 */
export async function buildSmtpTransportOptions(
  env: NodeJS.ProcessEnv,
  lookup: HostLookup = (hostname) => dns.lookup(hostname, { family: 4 }),
): Promise<nodemailer.TransportOptions> {
  const hostname = env.SMTP_HOST as string;
  const port = Number(env.SMTP_PORT ?? 587);
  let connectHost = hostname;
  try {
    const resolved = await lookup(hostname);
    if (resolved?.address) {
      connectHost = resolved.address;
    }
  } catch {
    // Fall back to the hostname; nodemailer's own resolution may still work.
  }
  return {
    host: connectHost,
    port,
    secure: port === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    // Certificate must still be validated against the real hostname,
    // not the IP we dialed.
    tls: { servername: hostname },
    // Short timeouts so a hung connection fails fast and the retry
    // below gets its chance instead of hanging the notification.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  } as nodemailer.TransportOptions;
}

export class SmtpMailProvider implements MailProvider {
  readonly name = 'smtp';
  readonly enabled = true;
  private readonly env: NodeJS.ProcessEnv;
  private readonly injectedTransporter?: Pick<nodemailer.Transporter, 'sendMail'>;
  private readonly lookup: HostLookup;
  private readonly from: string;
  private readonly notifyEmail: string;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    env: NodeJS.ProcessEnv,
    // Injectable for unit tests; production resolves the host through the
    // system resolver and creates a fresh transporter per attempt, so a
    // retry also gets a fresh DNS answer.
    deps: {
      transporter?: Pick<nodemailer.Transporter, 'sendMail'>;
      sleep?: (ms: number) => Promise<void>;
      lookup?: HostLookup;
    } = {},
  ) {
    this.env = env;
    this.injectedTransporter = deps.transporter;
    this.lookup =
      deps.lookup ?? ((hostname) => dns.lookup(hostname, { family: 4 }));
    this.from = env.SMTP_USER as string;
    this.notifyEmail = env.ORDER_NOTIFY_EMAIL as string;
    this.sleep =
      deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async sendEmail(email: OutgoingEmail): Promise<void> {
    await this.sendWithRetry(
      { from: this.from, to: email.to, subject: email.subject, text: email.text },
      `email to ${email.to}`,
    );
  }

  async sendOrderNotification(order: OrderNotification): Promise<void> {
    const message = {
      from: this.from,
      to: this.notifyEmail,
      subject: `سفارش تازه — ${order.customerName} — ${formatToman(order.totalToman)}`,
      text: buildOrderEmailText(order),
    };
    await this.sendWithRetry(message, `order ${order.orderId} notification`);
  }

  private async sendWithRetry(
    message: { from: string; to: string; subject: string; text: string },
    label: string,
  ): Promise<void> {
    // Retry transient failures (e.g. a momentary DNS timeout, seen live on
    // 2026-12-26): one blip must not lose the order email forever. Still
    // fire-and-forget from the order path; final failure is logged loudly
    // with the order id and rethrown for the caller's catch.
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAIL_MAX_ATTEMPTS; attempt += 1) {
      try {
        const transporter =
          this.injectedTransporter ??
          nodemailer.createTransport(
            await buildSmtpTransportOptions(this.env, this.lookup),
          );
        await transporter.sendMail(message);
        return;
      } catch (error) {
        lastError = error;
        if (attempt < MAIL_MAX_ATTEMPTS) {
          console.warn(
            `[mail] ${label} attempt ${attempt}/${MAIL_MAX_ATTEMPTS} failed, retrying:`,
            error instanceof Error ? error.message : error,
          );
          await this.sleep(MAIL_RETRY_DELAYS_MS[attempt - 1]);
        }
      }
    }
    console.error(
      `[mail] ${label} FAILED after ${MAIL_MAX_ATTEMPTS} attempts — email was NOT sent:`,
      lastError,
    );
    throw lastError;
  }
}

export function createMailProvider(env: NodeJS.ProcessEnv = process.env): MailProvider {
  const selected = (env.MAIL_PROVIDER ?? 'disabled').toLowerCase();
  if (selected === 'disabled' || selected === '') {
    return new DisabledMailProvider();
  }
  if (selected === 'smtp') {
    const missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'ORDER_NOTIFY_EMAIL'].filter(
      (key) => !env[key],
    );
    if (missing.length > 0) {
      // Refuse loudly, like the SMS factory: a misconfigured server must
      // never silently drop order notifications.
      throw new Error(
        `MAIL_PROVIDER=smtp but these settings are missing in apps/api/.env: ${missing.join(', ')}`,
      );
    }
    return new SmtpMailProvider(env);
  }
  throw new Error(
    `MAIL_PROVIDER="${selected}" is not implemented. Use "smtp" or "disabled".`,
  );
}
