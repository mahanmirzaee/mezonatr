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
  lines: { nameFa: string; volumeMl: number; quantity: number; unitPriceToman: number }[];
}

export interface MailProvider {
  readonly name: string;
  readonly enabled: boolean;
  sendOrderNotification(order: OrderNotification): Promise<void>;
}

export const MAIL_PROVIDER = Symbol('MAIL_PROVIDER');

function formatToman(value: number): string {
  return `${value.toLocaleString('fa-IR')} تومان`;
}

/** Plain-text body of the new-order email to the shop owner. */
export function buildOrderEmailText(order: OrderNotification): string {
  const lines = order.lines.map(
    (line) =>
      `- ${line.nameFa} (${line.volumeMl} میل) × ${line.quantity} — ${formatToman(line.unitPriceToman * line.quantity)}`,
  );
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
    '',
    `مبلغ کل: ${formatToman(order.totalToman)}`,
    `شناسه‌ی سفارش: ${order.orderId}`,
  ]
    .filter((line) => line !== '')
    .join('\n');
}

export class DisabledMailProvider implements MailProvider {
  readonly name = 'disabled';
  readonly enabled = false;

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

export class SmtpMailProvider implements MailProvider {
  readonly name = 'smtp';
  readonly enabled = true;
  private readonly transporter: Pick<nodemailer.Transporter, 'sendMail'>;
  private readonly from: string;
  private readonly notifyEmail: string;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    env: NodeJS.ProcessEnv,
    // Injectable for unit tests; production uses the real transporter.
    deps: {
      transporter?: Pick<nodemailer.Transporter, 'sendMail'>;
      sleep?: (ms: number) => Promise<void>;
    } = {},
  ) {
    this.transporter =
      deps.transporter ??
      nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT ?? 587),
        secure: Number(env.SMTP_PORT ?? 587) === 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
        // Short timeouts so a hung DNS/connection fails fast and the retry
        // below gets its chance instead of hanging the notification.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
    this.from = env.SMTP_USER as string;
    this.notifyEmail = env.ORDER_NOTIFY_EMAIL as string;
    this.sleep =
      deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async sendOrderNotification(order: OrderNotification): Promise<void> {
    const message = {
      from: this.from,
      to: this.notifyEmail,
      subject: `سفارش تازه — ${order.customerName} — ${formatToman(order.totalToman)}`,
      text: buildOrderEmailText(order),
    };
    // Retry transient failures (e.g. a momentary DNS timeout, seen live on
    // 2026-12-26): one blip must not lose the order email forever. Still
    // fire-and-forget from the order path; final failure is logged loudly
    // with the order id and rethrown for the caller's catch.
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAIL_MAX_ATTEMPTS; attempt += 1) {
      try {
        await this.transporter.sendMail(message);
        return;
      } catch (error) {
        lastError = error;
        if (attempt < MAIL_MAX_ATTEMPTS) {
          console.warn(
            `[mail] Order ${order.orderId} notification attempt ${attempt}/${MAIL_MAX_ATTEMPTS} failed, retrying:`,
            error instanceof Error ? error.message : error,
          );
          await this.sleep(MAIL_RETRY_DELAYS_MS[attempt - 1]);
        }
      }
    }
    console.error(
      `[mail] Order ${order.orderId} notification FAILED after ${MAIL_MAX_ATTEMPTS} attempts — owner was NOT emailed:`,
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
