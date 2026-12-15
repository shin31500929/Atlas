import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ConfigService } from '@nestjs/config';
import type { User, UsersService } from '../users/users.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TokenService } from './token.service';

jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

const user: User = {
  id: '3',
  email: 'alice@example.com',
  username: 'alice',
  name: 'Alice',
  avatarUrl: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};

describe('JwtAuthGuard', () => {
  const tokens = new TokenService({
    get: () => 'test-secret',
  } as unknown as ConfigService);
  let isPublic: boolean;
  let findById: jest.Mock;
  let guard: JwtAuthGuard;

  const contextWith = (authorization?: string) => {
    const request: { headers: Record<string, string>; user?: User } = {
      headers: authorization ? { authorization } : {},
    };
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { context, request };
  };

  beforeEach(() => {
    isPublic = false;
    findById = jest.fn().mockResolvedValue(user);
    const reflector = {
      getAllAndOverride: () => isPublic,
    } as unknown as Reflector;
    guard = new JwtAuthGuard(reflector, tokens, {
      findById,
    } as unknown as UsersService);
  });

  it('正しいトークンならユーザーを request.user に入れて通す', async () => {
    const { context, request } = contextWith(`Bearer ${tokens.sign('3')}`);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(findById).toHaveBeenCalledWith('3');
    expect(request.user).toEqual(user);
  });

  it('トークンが無い・壊れている・ユーザーが消えていたら 401', async () => {
    await expect(
      guard.canActivate(contextWith().context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      guard.canActivate(contextWith('Bearer broken').context),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    findById.mockResolvedValueOnce(null);
    await expect(
      guard.canActivate(contextWith(`Bearer ${tokens.sign('3')}`).context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('@Public() の API はトークン無しで通す', async () => {
    isPublic = true;
    await expect(guard.canActivate(contextWith().context)).resolves.toBe(true);
  });
});
