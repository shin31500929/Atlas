import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

/** アクセストークンの有効期間の既定値（30日） */
const DEFAULT_EXPIRES_IN_SEC = 60 * 60 * 24 * 30;

export type TokenPayload = {
  /** ユーザー ID */
  sub: string;
  iat: number;
  exp: number;
};

const base64url = (input: Buffer | string) =>
  Buffer.from(input).toString('base64url');

/**
 * アクセストークン（JWT / HS256）の発行と検証。
 *
 * 署名の鍵は環境変数 JWT_SECRET。
 * @nestjs/jwt は ESM のみで Jest から読めないため、Node 標準の crypto で実装している。
 */
@Injectable()
export class TokenService {
  private readonly secret: string;
  private readonly expiresInSec: number;

  constructor(configService: ConfigService) {
    const secret = configService.get<string>('JWT_SECRET');

    if (!secret) {
      throw new Error(
        'JWT_SECRET is not set (例: openssl rand -hex 32 で作った値を .env に書く)',
      );
    }

    this.secret = secret;

    const expiresIn = Number(configService.get<string>('JWT_EXPIRES_IN_SEC'));
    this.expiresInSec =
      Number.isInteger(expiresIn) && expiresIn > 0
        ? expiresIn
        : DEFAULT_EXPIRES_IN_SEC;
  }

  sign(userId: string, now = Date.now()): string {
    const iat = Math.floor(now / 1000);
    const payload: TokenPayload = {
      sub: userId,
      iat,
      exp: iat + this.expiresInSec,
    };

    const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = base64url(JSON.stringify(payload));

    return `${header}.${body}.${this.signature(`${header}.${body}`)}`;
  }

  /** 正しいトークンならペイロード、改ざん・期限切れ・形式違いなら null */
  verify(token: string, now = Date.now()): TokenPayload | null {
    const parts = token.split('.');

    if (parts.length !== 3) {
      return null;
    }

    const [header, body, signature] = parts;
    const expected = Buffer.from(this.signature(`${header}.${body}`));
    const actual = Buffer.from(signature);

    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      return null;
    }

    try {
      const parsedHeader = JSON.parse(
        Buffer.from(header, 'base64url').toString('utf8'),
      ) as { alg?: unknown };

      if (parsedHeader.alg !== 'HS256') {
        return null;
      }

      const payload = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8'),
      ) as Partial<TokenPayload>;

      if (
        typeof payload.sub !== 'string' ||
        typeof payload.exp !== 'number' ||
        typeof payload.iat !== 'number' ||
        payload.exp <= Math.floor(now / 1000)
      ) {
        return null;
      }

      return payload as TokenPayload;
    } catch {
      return null;
    }
  }

  private signature(data: string) {
    return createHmac('sha256', this.secret).update(data).digest('base64url');
  }
}
