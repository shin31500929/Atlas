import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { User } from './users.service';

@Controller('users')
export class UsersController {
  /** GET /users/me ログイン中のユーザー情報（issue #31） */
  @Get('me')
  me(@CurrentUser() user: User) {
    return user;
  }
}
