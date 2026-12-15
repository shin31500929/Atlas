import { Test, TestingModule } from '@nestjs/testing';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';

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
    await controller.findAll('10', '20', 'true');
    expect(findAll).toHaveBeenCalledWith({
      limit: 10,
      offset: 20,
      liked: true,
    });
  });

  it('指定の無いクエリは undefined のまま渡す', async () => {
    await controller.findAll(undefined, undefined, 'yes');
    expect(findAll).toHaveBeenCalledWith({
      limit: undefined,
      offset: undefined,
      liked: undefined,
    });
  });
});
