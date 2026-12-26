import { Module } from '@nestjs/common';
import { createMailProvider, MAIL_PROVIDER } from './mail-provider';

@Module({
  providers: [{ provide: MAIL_PROVIDER, useFactory: () => createMailProvider() }],
  exports: [MAIL_PROVIDER],
})
export class NotificationsModule {}
