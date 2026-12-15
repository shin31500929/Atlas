import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UsersService } from '../users/users.service';
import type { AuthenticatedRequest } from './current-user.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';
import { TokenService } from './token.service';

/**
 * すべての API の前で動くガード（AppModule で APP_GUARD として登録）。
 *
 * Authorization: Bearer <token> を検証し、ユーザーを request.user に入れる。
 * @Public() が付いた API だけはトークン無しで通す。
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: TokenService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<
        AuthenticatedRequest & { headers: Record<string, unknown> }
      >();

    const token = readBearerToken(request.headers.authorization);
    const payload = token ? this.tokenService.verify(token) : null;

    if (!payload) {
      throw new UnauthorizedException('ログインしてください');
    }

    // 退会などでユーザーが消えていたら、トークンが正しくても通さない
    const user = await this.usersService.findById(payload.sub);

    if (!user) {
      throw new UnauthorizedException('ログインしてください');
    }

    request.user = user;
    return true;
  }
}

function readBearerToken(header: unknown): string | null {
  if (typeof header !== 'string') {
    return null;
  }

  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}
