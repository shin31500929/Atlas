import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { unlink } from 'fs/promises';
import { basename, join } from 'path';
import { DatabaseService } from '../database/database.service';

/**
 * 記録中の投稿（写真・動画・コメント）。
 * 移動ログ（records）にぶら下がり、記録の詳細画面で軌跡と一緒に見られる。
 * タイムラインの投稿（posts）とは別物。
 */
export type MomentMediaType = 'image' | 'video';

export type MomentData = {
  id: string;
  recordId: string;
  /** 端末で振った ID（再送の重複よけ） */
  clientId: string | null;
  comment: string;
  /** /moments/<ファイル名>。コメントだけなら null */
  mediaPath: string | null;
  mediaType: MomentMediaType | null;
  latitude: number | null;
  longitude: number | null;
  /** 投稿した時刻（ISO 8601） */
  recordedAt: string;
};

export type MomentRow = {
  id: string;
  record_id: string;
  client_id: string | null;
  comment: string;
  media_path: string | null;
  media_type: MomentMediaType | null;
  latitude: number | null;
  longitude: number | null;
  recorded_at: Date;
};

export type CreateMomentInput = {
  comment?: string;
  clientId?: string;
  latitude?: number | string;
  longitude?: number | string;
  recordedAt?: string;
};

/** アップロードされたファイル（multer）のうち使う分だけ */
export type UploadedMedia = {
  filename: string;
  path: string;
  mimetype: string;
};

export const MOMENT_COLUMNS =
  'id, record_id, client_id, comment, media_path, media_type, latitude, longitude, recorded_at';

/** コメントの最大文字数 */
export const MAX_COMMENT_LENGTH = 2000;

const isValidId = (id: string) => /^\d+$/.test(id);

export const toMoment = (row: MomentRow): MomentData => ({
  id: String(row.id),
  recordId: String(row.record_id),
  clientId: row.client_id,
  comment: row.comment,
  mediaPath: row.media_path,
  mediaType: row.media_type,
  latitude: row.latitude,
  longitude: row.longitude,
  recordedAt: row.recorded_at.toISOString(),
});

const toCoord = (value: unknown, limit: number): number | null => {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) && Math.abs(num) <= limit ? num : null;
};

export const mediaTypeOf = (mimetype: string): MomentMediaType | null =>
  mimetype.startsWith('image/')
    ? 'image'
    : mimetype.startsWith('video/')
      ? 'video'
      : null;

@Injectable()
export class MomentsService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * 記録に投稿を足す。自分の記録にしか足せない（それ以外は 404）。
   * 同じ clientId で再送されたら、新しくは作らず前に作ったものを返す。
   */
  async create(
    userId: string,
    recordId: string,
    input: CreateMomentInput,
    media?: UploadedMedia,
  ): Promise<MomentData> {
    const comment = String(input.comment ?? '')
      .trim()
      .slice(0, MAX_COMMENT_LENGTH);
    const mediaType = media ? mediaTypeOf(media.mimetype) : null;
    const clientId =
      typeof input.clientId === 'string' && input.clientId.length > 0
        ? input.clientId.slice(0, 100)
        : null;
    const recordedAt =
      typeof input.recordedAt === 'string' &&
      Number.isFinite(Date.parse(input.recordedAt))
        ? input.recordedAt
        : new Date().toISOString();

    try {
      if (!isValidId(recordId)) {
        throw new NotFoundException('Record not found');
      }
      if (!comment && !mediaType) {
        throw new BadRequestException('写真・動画かコメントが必要です');
      }

      const [row] = await this.db.query<MomentRow>(
        `INSERT INTO record_moments
           (record_id, user_id, client_id, comment, media_path, media_type, latitude, longitude, recorded_at)
         SELECT r.id, $2, $3, $4, $5, $6, $7, $8, $9
         FROM records r WHERE r.id = $1 AND r.user_id = $2
         ON CONFLICT (record_id, client_id) DO NOTHING
         RETURNING ${MOMENT_COLUMNS}`,
        [
          recordId,
          userId,
          clientId,
          comment,
          mediaType && media ? `/moments/${media.filename}` : null,
          mediaType,
          toCoord(input.latitude, 90),
          toCoord(input.longitude, 180),
          recordedAt,
        ],
      );

      if (row) {
        return toMoment(row);
      }

      // 再送で既にある（ファイルは前回のものを使う）か、記録が無い・他人の記録
      const [existing] = clientId
        ? await this.db.query<MomentRow>(
            `SELECT ${MOMENT_COLUMNS} FROM record_moments
             WHERE record_id = $1 AND client_id = $2 AND user_id = $3`,
            [recordId, clientId, userId],
          )
        : [];
      if (!existing) {
        throw new NotFoundException('Record not found');
      }
      await this.removeFile(media);
      return toMoment(existing);
    } catch (error) {
      await this.removeFile(media);
      throw error;
    }
  }

  /**
   * 記録の投稿を古い順に返す。記録を見られる人（自分・投稿された記録）だけ。
   * isMine は自分の記録の投稿か（削除ボタンを出すかどうかに使う）
   */
  async findAll(
    userId: string,
    recordId: string,
  ): Promise<(MomentData & { isMine: boolean })[]> {
    if (!isValidId(recordId)) {
      return [];
    }
    const rows = await this.db.query<MomentRow & { is_mine: boolean }>(
      `SELECT m.id, m.record_id, m.client_id, m.comment, m.media_path, m.media_type,
              m.latitude, m.longitude, m.recorded_at,
              (r.user_id IS NOT NULL AND r.user_id = $2) AS is_mine
       FROM record_moments m
       JOIN records r ON r.id = m.record_id
       WHERE m.record_id = $1
         AND (r.user_id = $2
           OR EXISTS (SELECT 1 FROM posts p WHERE p.trip->>'recordId' = r.id::text))
       ORDER BY m.recorded_at, m.id`,
      [recordId, userId],
    );
    return rows.map((row) => ({ ...toMoment(row), isMine: !!row.is_mine }));
  }

  /**
   * 自分の記録の投稿を1件削除する。他人の記録・無い投稿は 404。
   * 写真・動画のファイルも消す。
   */
  async remove(userId: string, recordId: string, momentId: string) {
    const [row] =
      isValidId(recordId) && isValidId(momentId)
        ? await this.db.query<{ media_path: string | null }>(
            `DELETE FROM record_moments m
             USING records r
             WHERE m.id = $1 AND m.record_id = $2
               AND r.id = m.record_id AND r.user_id = $3
             RETURNING m.media_path`,
            [momentId, recordId, userId],
          )
        : [];

    if (!row) {
      throw new NotFoundException('Moment not found');
    }

    if (row.media_path) {
      // multer の保存先（./uploads/moments）と同じ場所。ファイル名以外は使わない
      await unlink(join('uploads', 'moments', basename(row.media_path))).catch(
        () => undefined,
      );
    }
  }

  private async removeFile(media?: UploadedMedia) {
    if (!media?.path) {
      return;
    }
    await unlink(media.path).catch(() => undefined);
  }
}
