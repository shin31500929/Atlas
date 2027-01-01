import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { MomentsService } from './moments.service';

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

describe('MomentsService', () => {
  let service: MomentsService;
  let query: jest.Mock<Promise<unknown[]>, [string, unknown[]?]>;

  const row = {
    id: '5',
    record_id: '1',
    client_id: 'm-1',
    comment: '富士山が見えた',
    media_path: '/moments/a.jpg',
    media_type: 'image',
    latitude: 35.1,
    longitude: 139.1,
    recorded_at: new Date('2026-12-01T00:10:00.000Z'),
  };
  const media = {
    filename: 'a.jpg',
    path: 'uploads/moments/a.jpg',
    mimetype: 'image/jpeg',
  };

  beforeEach(async () => {
    unlinkMock.mockClear();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MomentsService,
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

    service = module.get<MomentsService>(MomentsService);
  });

  it('自分の記録に写真つきの投稿を足す', async () => {
    query.mockResolvedValueOnce([row]);

    const result = await service.create(
      '9',
      '1',
      {
        comment: ' 富士山が見えた ',
        clientId: 'm-1',
        latitude: '35.1',
        longitude: '139.1',
        recordedAt: '2026-12-01T00:10:00.000Z',
      },
      media,
    );

    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('r.user_id = $2');
    expect(sql).toContain('ON CONFLICT (record_id, client_id) DO NOTHING');
    expect(params).toEqual([
      '1',
      '9',
      'm-1',
      '富士山が見えた',
      '/moments/a.jpg',
      'image',
      35.1,
      139.1,
      '2026-12-01T00:10:00.000Z',
    ]);
    expect(result).toMatchObject({
      id: '5',
      mediaType: 'image',
      recordedAt: '2026-12-01T00:10:00.000Z',
    });
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('同じ clientId の再送は前のものを返し、新しいファイルは消す', async () => {
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([row]);

    const result = await service.create(
      '9',
      '1',
      { comment: 'x', clientId: 'm-1' },
      media,
    );

    expect(result.id).toBe('5');
    expect(unlinkMock).toHaveBeenCalledWith('uploads/moments/a.jpg');
  });

  it('他人の記録・無い記録には足せない（404）', async () => {
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    await expect(
      service.create('9', '1', { comment: 'x', clientId: 'm-1' }, media),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(unlinkMock).toHaveBeenCalled();
  });

  it('写真・動画もコメントも無ければ 400', async () => {
    await expect(
      service.create('9', '1', { comment: '   ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('動画は video として保存する', async () => {
    query.mockResolvedValueOnce([{ ...row, media_type: 'video' }]);

    await service.create(
      '9',
      '1',
      {},
      { filename: 'b.mov', path: 'p', mimetype: 'video/quicktime' },
    );

    expect(query.mock.calls[0][1]?.[5]).toBe('video');
    expect(query.mock.calls[0][1]?.[4]).toBe('/moments/b.mov');
  });

  it('一覧は記録を見られる人だけ・古い順', async () => {
    query.mockResolvedValueOnce([row]);

    const result = await service.findAll('9', '1');

    expect(query.mock.calls[0][0]).toContain('ORDER BY m.recorded_at');
    expect(query.mock.calls[0][0]).toContain('r.user_id = $2');
    expect(result).toHaveLength(1);
    expect(await service.findAll('9', 'local-1')).toEqual([]);
  });

  it('一覧には自分の記録の投稿かどうか（isMine）が付く', async () => {
    query.mockResolvedValueOnce([{ ...row, is_mine: true }]);

    const [moment] = await service.findAll('9', '1');

    expect(moment.isMine).toBe(true);
  });

  describe('remove', () => {
    it('自分の記録の投稿を消し、写真のファイルも消す', async () => {
      query.mockResolvedValueOnce([{ media_path: '/moments/a.jpg' }]);

      await service.remove('9', '1', '5');

      const [sql, params] = query.mock.calls[0];
      expect(sql).toContain('DELETE FROM record_moments');
      expect(sql).toContain('r.user_id = $3');
      expect(params).toEqual(['5', '1', '9']);
      expect(unlinkMock).toHaveBeenCalledWith(
        expect.stringMatching(/uploads[\\/]moments[\\/]a\.jpg$/),
      );
    });

    it('他人の記録・無い投稿は 404（ファイルは消さない）', async () => {
      query.mockResolvedValueOnce([]);

      await expect(service.remove('9', '1', '5')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(service.remove('9', '1', 'abc')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(query).toHaveBeenCalledTimes(1);
      expect(unlinkMock).not.toHaveBeenCalled();
    });
  });
});
