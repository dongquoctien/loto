import { ConfigService } from '@nestjs/config';

/** No fallback: a public default would let anyone sign an admin token */
export function getJwtSecret(configService: ConfigService): string {
  const secret = configService.get<string>('JWT_SECRET')?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET is not set; refusing to start');
  }
  return secret;
}
