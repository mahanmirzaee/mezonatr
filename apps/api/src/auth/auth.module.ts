import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminGuard, JwtAuthGuard } from './jwt-auth.guard';
import { SMS_PROVIDER, createSmsProvider } from './sms/sms-provider';
import { NotificationsModule } from '../notifications/notifications.module';

export const DEV_JWT_SECRET = 'change-me-local-dev-only';

/**
 * Resolve the JWT signing secret (review fix).
 *
 * Local development may fall back to the well-known dev value, but in
 * production the API refuses to start without a real secret of at least
 * 32 characters: with a known default anyone could forge an admin token.
 */
export function resolveJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.JWT_SECRET;
  if (env.NODE_ENV === 'production') {
    if (!secret || secret === DEV_JWT_SECRET || secret.length < 32) {
      throw new Error(
        'JWT_SECRET must be set to a unique value of at least 32 characters in production.',
      );
    }
    return secret;
  }
  return secret ?? DEV_JWT_SECRET;
}

export const JWT_EXPIRES_IN_SECONDS = Number(
  process.env.JWT_EXPIRES_IN_SECONDS ?? 7 * 24 * 60 * 60,
);

/** «مرا به خاطر بسپار» checked: the session lasts thirty days. */
export const REMEMBER_ME_EXPIRES_IN_SECONDS = 30 * 24 * 60 * 60;

/**
 * Remember-me NOT checked: the JWT lives one day and the cookie is a
 * browser-session cookie (no maxAge), so closing the browser or a day
 * passing — whichever comes first — ends the session.
 */
export const SHORT_SESSION_EXPIRES_IN_SECONDS = 24 * 60 * 60;

@Module({
  imports: [
    NotificationsModule,
    JwtModule.register({
      secret: resolveJwtSecret(),
      signOptions: {
        expiresIn: JWT_EXPIRES_IN_SECONDS,
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAuthGuard,
    AdminGuard,
    { provide: SMS_PROVIDER, useFactory: () => createSmsProvider() },
  ],
  exports: [JwtAuthGuard, AdminGuard, JwtModule],
})
export class AuthModule {}
