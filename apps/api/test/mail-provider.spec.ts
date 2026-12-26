import {
  buildOrderEmailText,
  createMailProvider,
  DisabledMailProvider,
  SmtpMailProvider,
  type OrderNotification,
} from '../src/notifications/mail-provider';

const sampleOrder: OrderNotification = {
  orderId: 'order-1',
  customerName: 'مشتری تست',
  phone: '09123456789',
  city: 'تهران',
  address: 'آدرس تست',
  paymentMethod: 'CASH_ON_DELIVERY',
  totalToman: 3_199_000,
  giftAtomizer: true,
  lines: [
    { nameFa: 'کرید اونتوس', volumeMl: 100, quantity: 1, unitPriceToman: 3_199_000 },
  ],
};

describe('mail provider selection', () => {
  it('defaults to the disabled provider, which never throws', async () => {
    const provider = createMailProvider({});
    expect(provider).toBeInstanceOf(DisabledMailProvider);
    expect(provider.enabled).toBe(false);
    await expect(provider.sendOrderNotification(sampleOrder)).resolves.toBeUndefined();
  });

  it('refuses smtp when configuration is incomplete', () => {
    expect(() => createMailProvider({ MAIL_PROVIDER: 'smtp' })).toThrow('missing');
  });

  it('builds an smtp provider when fully configured', () => {
    const provider = createMailProvider({
      MAIL_PROVIDER: 'smtp',
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'owner@example.com',
      SMTP_PASS: 'app-password',
      ORDER_NOTIFY_EMAIL: 'owner@example.com',
    });
    expect(provider).toBeInstanceOf(SmtpMailProvider);
    expect(provider.enabled).toBe(true);
  });

  it('rejects unknown providers loudly', () => {
    expect(() => createMailProvider({ MAIL_PROVIDER: 'pigeon' })).toThrow(
      'not implemented',
    );
  });
});

describe('order email text', () => {
  it('contains the customer, items and total', () => {
    const text = buildOrderEmailText(sampleOrder);
    expect(text).toContain('مشتری تست');
    expect(text).toContain('09123456789');
    expect(text).toContain('کرید اونتوس');
    expect(text).toContain('اتومایزر');
  });
});

describe('smtp retry behaviour', () => {
  const env = {
    SMTP_HOST: 'smtp.example.com',
    SMTP_USER: 'owner@example.com',
    SMTP_PASS: 'app-password',
    ORDER_NOTIFY_EMAIL: 'owner@example.com',
  };

  it('retries transient failures and eventually sends', async () => {
    const sendMail = jest
      .fn()
      .mockRejectedValueOnce(new Error('DNS lookup timed out'))
      .mockRejectedValueOnce(new Error('connection reset'))
      .mockResolvedValueOnce({ messageId: 'ok' });
    const sleep = jest.fn().mockResolvedValue(undefined);
    const provider = new SmtpMailProvider(env, {
      transporter: { sendMail },
      sleep,
    });
    await expect(provider.sendOrderNotification(sampleOrder)).resolves.toBeUndefined();
    expect(sendMail).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('gives up after 3 attempts and throws', async () => {
    const sendMail = jest.fn().mockRejectedValue(new Error('still down'));
    const sleep = jest.fn().mockResolvedValue(undefined);
    const provider = new SmtpMailProvider(env, {
      transporter: { sendMail },
      sleep,
    });
    await expect(provider.sendOrderNotification(sampleOrder)).rejects.toThrow(
      'still down',
    );
    expect(sendMail).toHaveBeenCalledTimes(3);
  });
});
