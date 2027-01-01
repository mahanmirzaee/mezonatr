import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { AnalyticsService } from './analytics.service';

/**
 * One pageview beacon. The session id is a random token the browser
 * generates per tab session (sessionStorage); the shape is pinned so
 * the table can only ever hold ids and paths, never payloads.
 */
export class PageviewDto {
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'شناسه‌ی نشست معتبر نیست',
  })
  sessionId!: string;

  @IsString()
  @MaxLength(300)
  @Matches(/^\//, { message: 'مسیر صفحه باید با / شروع شود' })
  path!: string;
}

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /**
   * Public by necessity (anonymous visitors are the point), so the
   * defenses are the strict DTO shape above and a high-but-bounded
   * throttle: generous for a busy shop's real traffic, useless for
   * flooding the table from one client.
   */
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @Post('pageview')
  @HttpCode(204)
  async pageview(@Body() dto: PageviewDto): Promise<void> {
    await this.analytics.record(dto.sessionId, dto.path);
  }
}
