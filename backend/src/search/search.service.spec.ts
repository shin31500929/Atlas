import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { escapeLike, normalizeQuery, SearchService } from './search.service';

// @nestjs/config は ESM のみで Jest から読めないので、DB はモックにする
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

describe('SearchService', () => {
  let service: SearchService;
  let query: jest.Mock;

  beforeEach(async () => {
    query = jest.fn().mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        { provide: DatabaseService, useValue: { query } },
      ],
    }).compile();

    service = module.get(SearchService);
  });

  const lastCall = () =>
    query.mock.calls[query.mock.calls.length - 1] as [string, unknown[]];

  describe('searchPosts', () => {
    it('空の検索語では DB を見ずに空配列を返す', async () => {
      await expect(service.searchPosts({ q: '   ' })).resolves.toEqual([]);
      await expect(service.searchPosts({ q: '#' })).resolves.toEqual([]);
      await expect(service.searchPosts({})).resolves.toEqual([]);
      expect(query).not.toHaveBeenCalled();
    });

    it('キーワードは部分一致・大文字小文字を区別せず、本文/場所/タグを探す', async () => {
      await service.searchPosts({ q: ' Tokyo ' });

      const [sql, params] = lastCall();
      expect(params).toEqual([20, 0, '%Tokyo%']);
      expect(sql).toContain('p.content ILIKE $3');
      expect(sql).toContain('r.title ILIKE $3');
      expect(sql).toContain('r.story ILIKE $3');
      expect(sql).toContain('t ILIKE $3');
      expect(sql).toContain('ORDER BY p.created_at DESC, p.id DESC');
    });

    it('match=exact は小文字にした語で完全一致させる', async () => {
      await service.searchPosts({ q: 'Tokyo', match: 'exact' });

      const [sql, params] = lastCall();
      expect(params[2]).toBe('tokyo');
      expect(sql).toContain('lower(p.content) = $3');
      expect(sql).toContain('lower(t) = $3');
      expect(sql).not.toContain('ILIKE');
    });

    it('# で始まる語はタグだけを探す', async () => {
      await service.searchPosts({ q: '#ドライブ' });

      const [sql, params] = lastCall();
      expect(params[2]).toBe('%ドライブ%');
      expect(sql).toContain('t ILIKE $3');
      expect(sql).not.toContain('p.content ILIKE');
    });

    it('scope=tag はタグだけ、scope=place は場所だけを探す', async () => {
      await service.searchPosts({ q: '海', scope: 'tag' });
      let [sql] = lastCall();
      expect(lastCall()[1][2]).toBe('%海%');
      expect(sql).toContain('t ILIKE $3');
      expect(sql).not.toContain('r.title ILIKE');

      await service.searchPosts({ q: '江の島', scope: 'place' });
      [sql] = lastCall();
      expect(sql).toContain('r.title ILIKE $3 OR r.story ILIKE $3');
      expect(sql).not.toContain('p.content ILIKE');
      expect(sql).not.toContain('t ILIKE');

      await service.searchPosts({
        q: '江の島',
        scope: 'place',
        match: 'exact',
      });
      [sql] = lastCall();
      expect(sql).toContain('lower(r.title) = $3');
    });

    it('LIKE の特殊文字はエスケープし、limit は 1〜50 に収める', async () => {
      await service.searchPosts({ q: '100%_', limit: 999, offset: 40 });
      expect(lastCall()[1]).toEqual([50, 40, '%100\\%\\_%']);

      await service.searchPosts({ q: 'a', limit: 0, offset: -5 });
      expect(lastCall()[1]).toEqual([1, 0, '%a%']);
    });

    it('行を API の形に変換して返す', async () => {
      query.mockResolvedValueOnce([
        {
          id: 3,
          content: '東京ドライブ',
          image_path: null,
          like_count: 1,
          liked: false,
          created_at: new Date('2026-12-01T00:00:00Z'),
          trip: null,
        },
      ]);

      await expect(service.searchPosts({ q: '東京' })).resolves.toEqual([
        {
          id: '3',
          content: '東京ドライブ',
          imagePath: null,
          likeCount: 1,
          liked: false,
          createdAt: '2026-12-01T00:00:00.000Z',
          trip: null,
        },
      ]);
    });
  });

  describe('searchTags', () => {
    it('使われている投稿の多い順に返し、件数は数値にする', async () => {
      query.mockResolvedValueOnce([
        { tag: 'ドライブ', count: '4' },
        { tag: '海', count: 2 },
      ]);

      await expect(service.searchTags()).resolves.toEqual([
        { tag: 'ドライブ', count: 4 },
        { tag: '海', count: 2 },
      ]);
      const [sql, params] = lastCall();
      expect(sql).toContain('ORDER BY count DESC, MIN(tag) ASC');
      expect(sql).not.toContain('WHERE tag ILIKE');
      expect(params).toEqual([20]);
    });

    it('q があればそれを含むタグに絞る（先頭の # は無視）', async () => {
      await service.searchTags({ q: '#ドラ', limit: 5 });

      const [sql, params] = lastCall();
      expect(sql).toContain('WHERE tag ILIKE $2');
      expect(params).toEqual([5, '%ドラ%']);
    });
  });

  it('escapeLike / normalizeQuery', () => {
    expect(escapeLike('a\\b%c_d')).toBe('a\\\\b\\%c\\_d');
    expect(normalizeQuery(undefined)).toBe('');
    expect(normalizeQuery('x'.repeat(200))).toHaveLength(100);
  });
});
