import { Module } from '@nestjs/common';
import { createMailProvider, MAIL_PROVIDER } from './mail-provider';
import { MailOutboxService } from './mail-outbox.service';

@Module({
  providers: [
    { provide: MAIL_PROVIDER, useFactory: () => createMailProvider() },
    MailOutboxService,
  ],
  exports: [MAIL_PROVIDER, MailOutboxService],
})
export class NotificationsModule {}
