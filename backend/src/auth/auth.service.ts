import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  DuplicateUserError,
  UsersService,
  type User,
} from '../users/users.service';
import { hashPassword, verifyPassword } from './password';
import { TokenService } from './token.service';

export type AuthResult = {
  accessToken: string;
  user: User;
};

export type SignupInput = {
  email?: unknown;
  password?: unknown;
  username?: unknown;
  name?: unknown;
};

export type LoginInput = {
  email?: unknown;
  password?: unknown;
};

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 50;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

const asTrimmedString = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly tokenService: TokenService,
  ) {}

  async signup(input: SignupInput): Promise<AuthResult> {
    const email = asTrimmedString(input.email);
    const username = asTrimmedString(input.username);
    const name = asTrimmedString(input.name);
    const password = typeof input.password === 'string' ? input.password : '';

    const errors: string[] = [];

    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      errors.push('メールアドレスの形式が正しくありません');
    }
    if (!USERNAME_PATTERN.test(username)) {
      errors.push('ユーザー名は半角英数字と _ で3〜20文字にしてください');
    }
    if (name.length === 0 || name.length > NAME_MAX_LENGTH) {
      errors.push(`表示名は1〜${NAME_MAX_LENGTH}文字にしてください`);
    }
    if (
      password.length < PASSWORD_MIN_LENGTH ||
      password.length > PASSWORD_MAX_LENGTH
    ) {
      errors.push(`パスワードは${PASSWORD_MIN_LENGTH}文字以上にしてください`);
    }

    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    try {
      const user = await this.usersService.create({
        email,
        username,
        name,
        passwordHash: await hashPassword(password),
      });
      return this.issue(user);
    } catch (error) {
      if (error instanceof DuplicateUserError) {
        throw new ConflictException(
          error.field === 'username'
            ? 'このユーザー名は既に使われています'
            : 'このメールアドレスは既に登録されています',
        );
      }
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const email = asTrimmedString(input.email);
    const password = typeof input.password === 'string' ? input.password : '';

    const found =
      email && password
        ? await this.usersService.findByEmailWithPassword(email)
        : null;

    // メールアドレスが無いのか、パスワードが違うのかは区別して返さない
    if (!found || !(await verifyPassword(password, found.passwordHash))) {
      throw new UnauthorizedException(
        'メールアドレスまたはパスワードが正しくありません',
      );
    }

    return this.issue(found.user);
  }

  private issue(user: User): AuthResult {
    return { accessToken: this.tokenService.sign(user.id), user };
  }
}
