import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { User } from '../users/users.service';

/** JwtAuthGuard が request.user に入れたログインユーザー */
export type AuthenticatedRequest = { user?: User };

/**
 * ログイン中のユーザーを受け取る。
 *
 *   @Get()
 *   findAll(@CurrentUser() user: User) { ... user.id ... }
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
