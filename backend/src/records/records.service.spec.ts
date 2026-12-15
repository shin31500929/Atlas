import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { RecordsService } from './records.service';

// @nestjs/config は ESM のみで Jest から読めないので、DB はモックにする
jest.mock('../database/database.service', () => ({
  DatabaseService: class DatabaseService {},
}));

describe('RecordsService', () => {
  let service: RecordsService;
  let query: jest.Mock<Promise<unknown[]>, [string, unknown[]?]>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecordsService,
        {
          provide: DatabaseService,
          useValue: {
            query: (query = jest.fn<
              Promise<unknown[]>,
              [string, unknown[]?]
            >()),
          },
        },
      ],
    }).compile();

    service = module.get<RecordsService>(RecordsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('end', () => {
    const row = {
      id: '1',
      title: '移動記録',
      started_at: new Date('2026-12-01T00:00:00.000Z'),
      ended_at: new Date('2026-12-01T01:00:00.000Z'),
      created_at: new Date('2026-12-01T00:00:00.000Z'),
      story: null,
      tags: [],
    };

    it('渡された終了時刻で終了する（オフラインでためた記録の後送り用）', async () => {
      query.mockResolvedValue([row]);

      const result = await service.end('9', '1', '2026-12-01T01:00:00.000Z');

      expect(query.mock.calls[0][1]).toEqual([
        '1',
        '2026-12-01T01:00:00.000Z',
        '9',
      ]);
      expect(query.mock.calls[0][0]).toContain('AND user_id = $3');
      expect(result?.endedAt).toBe('2026-12-01T01:00:00.000Z');
    });

    it('終了時刻が無い・読めないときは null を渡して now() にまかせる', async () => {
      query.mockResolvedValue([row]);

      await service.end('9', '1');
      await service.end('9', '1', 'not-a-date');

      expect(query.mock.calls[0][1]).toEqual(['1', null, '9']);
      expect(query.mock.calls[1][1]).toEqual(['1', null, '9']);
    });
  });

  describe('findOne', () => {
    it('自分の記録か投稿された記録だけを対象にする', async () => {
      query.mockResolvedValue([]);

      await expect(service.findOne('9', '1')).resolves.toBeNull();

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('r.user_id = $2');
      expect(sql).toContain("p.trip->>'recordId' = r.id::text");
      expect(params).toEqual(['1', '9']);
    });

    it('記録IDが数字でなければ DB に投げない', async () => {
      await expect(service.findOne('9', 'local-abc')).resolves.toBeNull();
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('addLocations', () => {
    it('有効な座標だけを1回のクエリでまとめて入れる', async () => {
      query.mockResolvedValue([{ id: '10' }, { id: '11' }]);

      const result = await service.addLocations('9', '5', [
        {
          latitude: 35.1,
          longitude: 139.1,
          recordedAt: '2026-12-01T00:00:00Z',
        },
        {
          latitude: 35.2,
          longitude: 139.2,
          recordedAt: '2026-12-01T00:00:10Z',
        },
        { latitude: 999, longitude: 139.2, recordedAt: '2026-12-01T00:00:20Z' },
        { latitude: 35.3, longitude: 139.3, recordedAt: 'bad' },
      ]);

      expect(query).toHaveBeenCalledTimes(1);
      expect(query.mock.calls[0][1]).toEqual([
        '5',
        [35.1, 35.2],
        [139.1, 139.2],
        ['2026-12-01T00:00:00Z', '2026-12-01T00:00:10Z'],
        '9',
      ]);
      expect(query.mock.calls[0][0]).toContain('r.user_id = $5');
      expect(result).toEqual({ inserted: 2 });
    });

    it('記録IDが数字でない・座標が空なら DB に投げない', async () => {
      expect(
        await service.addLocations('9', 'local-abc', [
          { latitude: 35, longitude: 139, recordedAt: '2026-12-01T00:00:00Z' },
        ]),
      ).toEqual({ inserted: 0 });
      expect(await service.addLocations('9', '5', [])).toEqual({
        inserted: 0,
      });
      expect(query).not.toHaveBeenCalled();
    });
  });
});
