import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { DuplicateUserError, type User } from '../users/users.service';
import type { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { hashPassword, verifyPassword } from './password';
import { TokenService } from './token.service';

// @nestjs/config は ESM のみで Jest から読めないので、型だけ使ってモックにする
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

const config = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

const user: User = {
  id: '3',
  email: 'alice@example.com',
  username: 'alice',
  name: 'Alice',
  avatarUrl: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};

describe('password', () => {
  it('ハッシュ化したパスワードだけが一致する', async () => {
    const stored = await hashPassword('correct horse');

    expect(stored).not.toContain('correct horse');
    await expect(verifyPassword('correct horse', stored)).resolves.toBe(true);
    await expect(verifyPassword('wrong', stored)).resolves.toBe(false);
    await expect(verifyPassword('x', 'garbage')).resolves.toBe(false);
  });
});

describe('TokenService', () => {
  const tokens = new TokenService(config({ JWT_SECRET: 'test-secret' }));

  it('発行したトークンを検証でき、ユーザー ID が取れる', () => {
    const token = tokens.sign('3');
    expect(tokens.verify(token)?.sub).toBe('3');
  });

  it('改ざん・別の鍵・期限切れのトークンは通さない', () => {
    const token = tokens.sign('3');
    const [header, , signature] = token.split('.');
    const forgedBody = Buffer.from(
      JSON.stringify({ sub: '1', iat: 0, exp: 9999999999 }),
    ).toString('base64url');

    expect(tokens.verify(`${header}.${forgedBody}.${signature}`)).toBeNull();
    expect(
      new TokenService(config({ JWT_SECRET: 'other' })).verify(token),
    ).toBeNull();
    expect(
      tokens.verify(token, Date.now() + 31 * 24 * 60 * 60 * 1000),
    ).toBeNull();
    expect(tokens.verify('not-a-token')).toBeNull();
  });

  it('JWT_SECRET が無いと起動しない', () => {
    expect(() => new TokenService(config({}))).toThrow('JWT_SECRET');
  });
});

describe('AuthService', () => {
  let usersService: {
    create: jest.Mock;
    findByEmailWithPassword: jest.Mock;
  };
  let service: AuthService;
  const tokens = new TokenService(config({ JWT_SECRET: 'test-secret' }));

  beforeEach(() => {
    usersService = {
      create: jest.fn().mockResolvedValue(user),
      findByEmailWithPassword: jest.fn(),
    };
    service = new AuthService(usersService as unknown as UsersService, tokens);
  });

  describe('signup', () => {
    const input = {
      email: ' alice@example.com ',
      password: 'password123',
      username: 'alice',
      name: 'Alice',
    };

    it('ユーザーを作り、トークンとユーザーを返す', async () => {
      const result = await service.signup(input);

      expect(result.user).toEqual(user);
      expect(tokens.verify(result.accessToken)?.sub).toBe('3');

      const [[created]] = usersService.create.mock.calls as [
        [{ email: string; passwordHash: string }],
      ];
      expect(created.email).toBe('alice@example.com');
      await expect(
        verifyPassword('password123', created.passwordHash),
      ).resolves.toBe(true);
    });

    it('入力が正しくなければ 400 で全部の理由を返す', async () => {
      const error: unknown = await service
        .signup({ email: 'x', password: 'short', username: 'a', name: '' })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(
        ((error as BadRequestException).getResponse() as { message: string[] })
          .message,
      ).toHaveLength(4);
      expect(usersService.create).not.toHaveBeenCalled();
    });

    it('メールアドレス・ユーザー名の重複は 409', async () => {
      usersService.create.mockRejectedValueOnce(
        new DuplicateUserError('username'),
      );
      await expect(service.signup(input)).rejects.toThrow(
        new ConflictException('このユーザー名は既に使われています'),
      );
    });
  });

  describe('login', () => {
    it('パスワードが合えばトークンを返す', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue({
        user,
        passwordHash: await hashPassword('password123'),
      });

      const result = await service.login({
        email: 'Alice@example.com',
        password: 'password123',
      });
      expect(result.user).toEqual(user);
      expect(tokens.verify(result.accessToken)?.sub).toBe('3');
    });

    it('パスワード違い・未登録は同じ 401 を返す', async () => {
      usersService.findByEmailWithPassword.mockResolvedValueOnce({
        user,
        passwordHash: await hashPassword('password123'),
      });
      await expect(
        service.login({ email: 'alice@example.com', password: 'nope' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      usersService.findByEmailWithPassword.mockResolvedValueOnce(null);
      await expect(
        service.login({ email: 'bob@example.com', password: 'password123' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});
