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

export class SmtpMailProvider implements MailProvider {
  readonly name = 'smtp';
  readonly enabled = true;
  private readonly transporter: nodemailer.Transporter;
  private readonly from: string;
  private readonly notifyEmail: string;

  constructor(env: NodeJS.ProcessEnv) {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT ?? 587),
      secure: Number(env.SMTP_PORT ?? 587) === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
    this.from = env.SMTP_USER as string;
    this.notifyEmail = env.ORDER_NOTIFY_EMAIL as string;
  }

  async sendOrderNotification(order: OrderNotification): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: this.notifyEmail,
      subject: `سفارش تازه — ${order.customerName} — ${formatToman(order.totalToman)}`,
      text: buildOrderEmailText(order),
    });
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
