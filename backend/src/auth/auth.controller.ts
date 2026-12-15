import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AuthService, type LoginInput, type SignupInput } from './auth.service';
import { Public } from './public.decorator';

/**
 * 認証 API（issue #25）
 *   POST /auth/signup { email, password, username, name } → { accessToken, user }
 *   POST /auth/login  { email, password }                 → { accessToken, user }
 * 以降のリクエストは Authorization: Bearer <accessToken> を付けて呼ぶ。
 */
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  signup(@Body() body: SignupInput) {
    return this.authService.signup(body ?? {});
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginInput) {
    return this.authService.login(body ?? {});
  }
}
