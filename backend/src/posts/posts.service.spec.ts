import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { PostsService } from './posts.service';

// @nestjs/config は ESM のみで Jest から読めないので、DB はモックにする
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

describe('PostsService', () => {
  let service: PostsService;
  let query: jest.Mock;

  beforeEach(async () => {
    query = jest.fn().mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: DatabaseService, useValue: { query } },
      ],
    }).compile();

    service = module.get<PostsService>(PostsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('既定では20件・先頭から、新しい順で取得する', async () => {
      await service.findAll('3');

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('ORDER BY p.created_at DESC, p.id DESC');
      expect(sql).not.toContain('WHERE');
      expect(params).toEqual([20, 0]);
    });

    it('limit は100件までに抑え、不正な値は既定値に戻す', async () => {
      await service.findAll('3', { limit: 1000, offset: 40 });
      expect(query).toHaveBeenNthCalledWith(1, expect.any(String), [100, 40]);

      await service.findAll('3', { limit: Number.NaN, offset: -1 });
      expect(query).toHaveBeenNthCalledWith(2, expect.any(String), [20, 0]);
    });

    it('liked を指定するとその条件で絞り込む', async () => {
      await service.findAll('3', { limit: 10, liked: true });

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('WHERE p.liked = $3');
      expect(params).toEqual([10, 0, true]);
    });

    it('mine: true でログイン中のユーザーの投稿だけに絞る', async () => {
      await service.findAll('3', { liked: true, mine: true });

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('WHERE p.liked = $3 AND p.user_id = $4');
      expect(params).toEqual([20, 0, true, '3']);
    });

    it('行を API の形に変換して返す', async () => {
      const createdAt = new Date('2026-12-01T00:00:00Z');
      query.mockResolvedValueOnce([
        {
          id: 7,
          content: 'hello',
          image_path: null,
          like_count: 2,
          liked: true,
          created_at: createdAt,
          trip: null,
          user_id: 3,
          author_username: 'alice',
          author_name: 'Alice',
          author_avatar_url: null,
        },
        {
          id: 6,
          content: 'old',
          image_path: null,
          like_count: 0,
          liked: false,
          created_at: createdAt,
          trip: null,
          user_id: null,
          author_username: null,
          author_name: null,
          author_avatar_url: null,
        },
      ]);

      await expect(service.findAll('3')).resolves.toEqual([
        {
          id: '7',
          content: 'hello',
          imagePath: null,
          likeCount: 2,
          liked: true,
          createdAt: createdAt.toISOString(),
          trip: null,
          author: {
            id: '3',
            username: 'alice',
            name: 'Alice',
            avatarUrl: null,
          },
          isMine: true,
        },
        {
          id: '6',
          content: 'old',
          imagePath: null,
          likeCount: 0,
          liked: false,
          createdAt: createdAt.toISOString(),
          trip: null,
          author: null,
          isMine: false,
        },
      ]);
    });
  });
});
