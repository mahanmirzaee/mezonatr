import { ServiceUnavailableException } from '@nestjs/common';
import {
  DisabledSmsProvider,
  createSmsProvider,
} from '../src/auth/sms/sms-provider';

describe('SMS provider (panel not set up yet)', () => {
  it('defaults to the disabled provider', () => {
    const provider = createSmsProvider({});
    expect(provider).toBeInstanceOf(DisabledSmsProvider);
    expect(provider.enabled).toBe(false);
  });

  it('fails honestly instead of pretending an OTP was sent', async () => {
    const provider = new DisabledSmsProvider();
    await expect(provider.sendOtp('09123456789', '123456')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('refuses an unimplemented provider name loudly', () => {
    expect(() => createSmsProvider({ SMS_PROVIDER: 'some-panel' })).toThrow(
      /not implemented yet/,
    );
  });
});
