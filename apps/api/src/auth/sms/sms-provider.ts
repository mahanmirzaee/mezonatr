import { ServiceUnavailableException } from '@nestjs/common';

/**
 * SMS sending boundary.
 *
 * Customer login will be SMS OTP once Mahan sets up an SMS panel
 * (decision 2026-12-25). Until then the only provider is the disabled one
 * below: it must fail honestly instead of pretending a code was sent.
 * When the panel exists, add a real provider class implementing this
 * interface and select it via SMS_PROVIDER; auth code does not change.
 */
export interface SmsProvider {
  readonly name: string;
  readonly enabled: boolean;
  sendOtp(phone: string, code: string): Promise<void>;
}

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

export class DisabledSmsProvider implements SmsProvider {
  readonly name = 'disabled';
  readonly enabled = false;

  async sendOtp(_phone: string, _code: string): Promise<void> {
    throw new ServiceUnavailableException(
      'ورود پیامکی هنوز فعال نیست؛ پنل پیامک هنوز راه‌اندازی نشده است. فعلاً با ایمیل وارد شوید.',
    );
  }
}

export function createSmsProvider(env: NodeJS.ProcessEnv = process.env): SmsProvider {
  const selected = (env.SMS_PROVIDER ?? 'disabled').toLowerCase();
  if (selected === 'disabled' || selected === '') {
    return new DisabledSmsProvider();
  }
  // No real provider is implemented yet. Refuse unknown values loudly so a
  // misconfigured server never silently drops OTP codes.
  throw new Error(
    `SMS_PROVIDER="${selected}" is not implemented yet. ` +
      'Implement a provider for the chosen SMS panel first, or set SMS_PROVIDER=disabled.',
  );
}
