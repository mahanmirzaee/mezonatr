import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check(): { ok: true; service: string } {
    return { ok: true, service: 'mezonatr-api' };
  }
}
