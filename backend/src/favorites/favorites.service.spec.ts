import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { FavoritesService } from './favorites.service';

// @nestjs/config は ESM のみで Jest から読めないので、DB はモックにする
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

describe('FavoritesService', () => {
  let service: FavoritesService;
  let query: jest.Mock;

  beforeEach(async () => {
    query = jest.fn().mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FavoritesService,
        { provide: DatabaseService, useValue: { query } },
      ],
    }).compile();

    service = module.get<FavoritesService>(FavoritesService);
  });

  const postExists = () => query.mockResolvedValueOnce([{ '?column?': 1 }]);

  describe('add', () => {
    it('ON CONFLICT DO NOTHING で二重登録しない', async () => {
      postExists();
      query.mockResolvedValueOnce([]); // INSERT
      query.mockResolvedValueOnce([{ favorited: true, favorite_count: '1' }]);

      await expect(service.add('0', '5')).resolves.toEqual({
        postId: '5',
        favorited: true,
        favoriteCount: 1,
      });

      const [sql, params] = query.mock.calls[1] as [string, unknown[]];
      expect(sql).toContain('INSERT INTO favorites');
      expect(sql).toContain('ON CONFLICT (user_id, post_id) DO NOTHING');
      expect(params).toEqual(['0', '5']);
    });

    it('投稿が無ければ 404', async () => {
      await expect(service.add('0', '999')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(query).toHaveBeenCalledTimes(1);
    });

    it('数字でない id は DB に問い合わせずに 404', async () => {
      await expect(service.add('0', 'abc')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('自分のお気に入りだけ消す', async () => {
      postExists();
      query.mockResolvedValueOnce([]); // DELETE
      query.mockResolvedValueOnce([{ favorited: false, favorite_count: 0 }]);

      await expect(service.remove('0', '5')).resolves.toEqual({
        postId: '5',
        favorited: false,
        favoriteCount: 0,
      });

      const [sql, params] = query.mock.calls[1] as [string, unknown[]];
      expect(sql).toContain('DELETE FROM favorites');
      expect(sql).toContain('user_id = $1 AND post_id = $2');
      expect(params).toEqual(['0', '5']);
    });
  });

  describe('favoritedPostIds', () => {
    it('数字の id だけを重複なしで1回で問い合わせる', async () => {
      query.mockResolvedValueOnce([{ post_id: '2' }]);

      await expect(
        service.favoritedPostIds('0', ['1', '2', '2', 'x', '']),
      ).resolves.toEqual(['2']);

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('post_id = ANY($2::bigint[])');
      expect(params).toEqual(['0', ['1', '2']]);
    });

    it('id が無ければ DB に問い合わせない', async () => {
      await expect(service.favoritedPostIds('0', [''])).resolves.toEqual([]);
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it('お気に入りした新しい順に、limit は100件までで返す', async () => {
      const createdAt = new Date('2026-12-01T00:00:00Z');
      const favoritedAt = new Date('2026-12-02T00:00:00Z');
      query.mockResolvedValueOnce([
        {
          id: '3',
          content: 'hello',
          image_path: null,
          like_count: 2,
          liked: false,
          created_at: createdAt,
          trip: null,
          favorited_at: favoritedAt,
        },
      ]);

      const result = await service.list('0', { limit: 1000, offset: -1 });

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('ORDER BY f.created_at DESC');
      expect(params).toEqual(['0', 100, 0]);
      expect(result).toEqual([
        {
          id: '3',
          content: 'hello',
          imagePath: null,
          likeCount: 2,
          liked: false,
          createdAt: createdAt.toISOString(),
          trip: null,
          author: null,
          isMine: false,
          favoritedAt: favoritedAt.toISOString(),
        },
      ]);
    });
  });
});
