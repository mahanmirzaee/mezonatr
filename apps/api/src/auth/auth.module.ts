import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminGuard, JwtAuthGuard } from './jwt-auth.guard';
import { SMS_PROVIDER, createSmsProvider } from './sms/sms-provider';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'change-me-local-dev-only',
      signOptions: {
        expiresIn: Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 7 * 24 * 60 * 60),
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
