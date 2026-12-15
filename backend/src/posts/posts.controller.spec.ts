import { Test, TestingModule } from '@nestjs/testing';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import type { User } from '../users/users.service';

const user: User = {
  id: '3',
  email: 'a@example.com',
  username: 'alice',
  name: 'Alice',
  avatarUrl: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};

// @nestjs/config は ESM のみで Jest から読めないので、DB はモックにする
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

describe('PostsController', () => {
  let controller: PostsController;
  let findAll: jest.Mock;

  beforeEach(async () => {
    findAll = jest.fn().mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PostsController],
      providers: [{ provide: PostsService, useValue: { findAll } }],
    }).compile();

    controller = module.get<PostsController>(PostsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('クエリ文字列を数値・真偽値に変換して渡す', async () => {
    await controller.findAll(user, '10', '20', 'true', 'true');
    expect(findAll).toHaveBeenCalledWith('3', {
      limit: 10,
      offset: 20,
      liked: true,
      mine: true,
    });
  });

  it('指定の無いクエリは undefined のまま渡す', async () => {
    await controller.findAll(user, undefined, undefined, 'yes');
    expect(findAll).toHaveBeenCalledWith('3', {
      limit: undefined,
      offset: undefined,
      liked: undefined,
      mine: false,
    });
  });
});
