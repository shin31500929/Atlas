import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { PostsService } from './posts.service';

// @nestjs/config は ESM のみで Jest から読めないので、DB はモックにする
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

const unlinkMock = jest
  .fn<Promise<void>, unknown[]>()
  .mockResolvedValue(undefined);
jest.mock('fs/promises', () => ({
  unlink: (...args: unknown[]) => unlinkMock(...args),
}));

describe('PostsService', () => {
  let service: PostsService;
  let query: jest.Mock;

  beforeEach(async () => {
    unlinkMock.mockClear();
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

  describe('findProfileFeed', () => {
    it('自分の投稿と記録中の投稿を、新しい順に混ぜて返す', async () => {
      const at = new Date('2026-12-01T00:00:00Z');
      query
        .mockResolvedValueOnce([
          { kind: 'moment', id: '5' },
          { kind: 'post', id: '7' },
        ])
        .mockResolvedValueOnce([
          {
            id: 7,
            content: 'hello',
            image_path: null,
            like_count: 0,
            liked: false,
            created_at: at,
            trip: null,
            user_id: 3,
            author_username: 'alice',
            author_name: 'Alice',
            author_avatar_url: null,
          },
        ])
        .mockResolvedValueOnce([
          {
            id: '5',
            record_id: '1',
            client_id: 'm-1',
            comment: '富士山',
            media_path: '/moments/a.jpg',
            media_type: 'image',
            latitude: 35,
            longitude: 139,
            recorded_at: at,
            record_title: '朝の散歩',
          },
        ]);

      const items = await service.findProfileFeed('3', { limit: 10 });

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('UNION ALL');
      expect(sql).toContain('FROM record_moments m');
      expect(params).toEqual(['3', 10, 0]);
      expect(items.map((item) => item.type)).toEqual(['moment', 'post']);
      expect(items[0]).toEqual({
        type: 'moment',
        moment: expect.objectContaining({
          id: '5',
          recordId: '1',
          comment: '富士山',
          recordTitle: '朝の散歩',
        }) as unknown,
      });
      expect(items[1]).toEqual({
        type: 'post',
        post: expect.objectContaining({ id: '7', isMine: true }) as unknown,
      });
    });

    it('1件も無ければ中身は取りに行かない', async () => {
      await expect(service.findProfileFeed('3')).resolves.toEqual([]);
      expect(query).toHaveBeenCalledTimes(1);
    });
  });

  describe('findOne', () => {
    const baseRow = {
      id: 5,
      content: '海までドライブ',
      image_path: '/posts/1.jpg',
      like_count: 2,
      liked: true,
      created_at: new Date('2026-12-01T00:00:00Z'),
      trip: null,
      user_id: 3,
      author_username: 'alice',
      author_name: 'Alice',
      author_avatar_url: null,
      record_id: null,
      record_title: null,
      record_story: null,
      record_tags: null,
      record_started_at: null,
      record_ended_at: null,
    };

    it('数字でない id や存在しない id は 404', async () => {
      await expect(service.findOne('3', 'abc')).rejects.toThrow(
        'Post not found',
      );
      expect(query).not.toHaveBeenCalled();

      await expect(service.findOne('3', '99')).rejects.toThrow(
        'Post not found',
      );
      expect(query).toHaveBeenCalledWith(expect.any(String), ['99']);
    });

    it('記録の無い投稿は record: null', async () => {
      query.mockResolvedValueOnce([baseRow]);

      await expect(service.findOne('3', '5')).resolves.toEqual({
        id: '5',
        content: '海までドライブ',
        imagePath: '/posts/1.jpg',
        likeCount: 2,
        liked: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        trip: null,
        author: { id: '3', username: 'alice', name: 'Alice', avatarUrl: null },
        isMine: true,
        record: null,
      });
    });

    it('移動記録から投稿されたものは記録の詳細も返す', async () => {
      const trip = {
        recordId: '8',
        distanceKm: 12.3,
        maxSpeedKmh: 60,
        elapsedMs: 600000,
        startedAt: '2026-12-01T00:00:00.000Z',
        tags: ['海'],
      };
      query.mockResolvedValueOnce([
        {
          ...baseRow,
          trip,
          record_id: '8',
          record_title: '江の島',
          record_story: '晴れていた',
          record_tags: ['海', 'ドライブ'],
          record_started_at: new Date('2026-12-01T00:00:00Z'),
          record_ended_at: new Date('2026-12-01T00:10:00Z'),
        },
      ]);

      const detail = await service.findOne('3', '5');
      expect(detail.trip).toEqual(trip);
      expect(detail.record).toEqual({
        id: '8',
        title: '江の島',
        story: '晴れていた',
        tags: ['海', 'ドライブ'],
        startedAt: '2026-12-01T00:00:00.000Z',
        endedAt: '2026-12-01T00:10:00.000Z',
      });
      const [sql] = query.mock.calls[0] as [string];
      expect(sql).toContain('LEFT JOIN records r');
      expect(sql).toContain('LEFT JOIN users u');
    });
  });

  describe('remove', () => {
    it('自分の投稿だけを消し、画像ファイルも消す', async () => {
      query.mockResolvedValueOnce([{ image_path: '/posts/123.jpg' }]);

      await service.remove('3', '7');

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('DELETE FROM posts WHERE id = $1 AND user_id = $2');
      expect(params).toEqual(['7', '3']);
      expect(unlinkMock).toHaveBeenCalledWith(
        expect.stringMatching(/uploads[\\/]posts[\\/]123\.jpg$/),
      );
    });

    it('他人の投稿・無い投稿・不正な id は 404', async () => {
      await expect(service.remove('3', '7')).rejects.toThrow('Post not found');
      await expect(service.remove('3', 'abc')).rejects.toThrow(
        'Post not found',
      );
      expect(query).toHaveBeenCalledTimes(1);
      expect(unlinkMock).not.toHaveBeenCalled();
    });
  });
});
