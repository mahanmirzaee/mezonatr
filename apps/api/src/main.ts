import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

/**
 * Trust the reverse proxy's forwarded client IP ONLY when explicitly
 * enabled (TRUST_PROXY=true, or a hop count like TRUST_PROXY=1).
 * Default off: without a proxy, trusting X-Forwarded-For would let
 * anyone spoof their IP and dodge the per-IP rate limits. On hosting
 * behind one proxy, enable it so rate limits see the real customer IP
 * instead of one shared proxy IP for everybody.
 */
export function trustProxySetting(
  env: NodeJS.ProcessEnv = process.env,
): boolean | number {
  const raw = env.TRUST_PROXY?.trim().toLowerCase();
  if (!raw || raw === 'false' || raw === '0') return false;
  if (raw === 'true') return true;
  const hops = Number.parseInt(raw, 10);
  return Number.isInteger(hops) && hops > 0 ? hops : false;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const trustProxy = trustProxySetting();
  if (trustProxy !== false) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxy);
  }
  // Security headers (review fix).
  app.use(helmet());
  // credentials: true so the storefront can send the httpOnly session
  // cookie; the origin stays pinned to the configured web origin.
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
    credentials: true,
    // Nest's default method list omits PATCH, which the admin panel
    // needs for order-status and price/stock updates.
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`mezonatr-api listening on http://localhost:${port}`);
}

// Guarded so tests can import trustProxySetting without starting a server.
if (require.main === module) {
  void bootstrap();
}
