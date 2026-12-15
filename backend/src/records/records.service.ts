import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export type RecordData = {
  id: string;
  title: string;
  startedAt: string;
  endedAt: string | null;
  createdAt: string;
  story: string | null;
  tags: string[];
};

export type LocationData = {
  id: string;
  recordId: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
};

type RecordRow = {
  id: string;
  title: string;
  started_at: Date;
  ended_at: Date | null;
  created_at: Date;
  story: string | null;
  tags: string[];
};

type LocationRow = {
  id: string;
  record_id: string;
  latitude: number;
  longitude: number;
  recorded_at: Date;
};

const RECORD_COLUMNS =
  'id, title, started_at, ended_at, created_at, story, tags';
const LOCATION_COLUMNS = 'id, record_id, latitude, longitude, recorded_at';

/** DB の id は数字だけ。端末で作った仮 id などは DB に投げずに「無い」扱いにする */
const isValidId = (id: string) => /^\d+$/.test(id);

/**
 * 記録 r をユーザー $2 が見てよいか。
 * 自分の記録か、投稿された記録（タイムラインから誰でもルートを見られる）なら見られる。
 */
const VISIBLE_TO_USER = `r.user_id = $2
  OR EXISTS (SELECT 1 FROM posts p WHERE p.trip->>'recordId' = r.id::text)`;

/** 一括追加で1回に受け付ける座標の最大数 */
export const MAX_BULK_LOCATIONS = 1000;

const isValidDate = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value));

const toRecord = (row: RecordRow): RecordData => ({
  id: String(row.id),
  title: row.title,
  startedAt: row.started_at.toISOString(),
  endedAt: row.ended_at ? row.ended_at.toISOString() : null,
  createdAt: row.created_at.toISOString(),
  story: row.story,
  tags: row.tags ?? [],
});

const toLocation = (row: LocationRow): LocationData => ({
  id: String(row.id),
  recordId: String(row.record_id),
  latitude: row.latitude,
  longitude: row.longitude,
  recordedAt: row.recorded_at.toISOString(),
});

@Injectable()
export class RecordsService {
  constructor(private readonly db: DatabaseService) {}

  /** ログイン中のユーザーの記録だけを返す */
  async findAll(userId: string) {
    const rows = await this.db.query<RecordRow>(
      `SELECT ${RECORD_COLUMNS} FROM records
       WHERE user_id = $1
       ORDER BY started_at DESC, id DESC`,
      [userId],
    );
    return rows.map(toRecord);
  }

  /**
   * 記録を1件返す。自分の記録か、誰かが投稿した記録（タイムラインから開く）だけ。
   * それ以外は null。
   */
  async findOne(userId: string, id: string) {
    if (!isValidId(id)) {
      return null;
    }

    const [row] = await this.db.query<RecordRow>(
      `SELECT ${RECORD_COLUMNS} FROM records r
       WHERE r.id = $1
         AND (${VISIBLE_TO_USER})`,
      [id, userId],
    );
    return row ? toRecord(row) : null;
  }

  async create(userId: string, data: { title: string; startedAt: string }) {
    const [row] = await this.db.query<RecordRow>(
      `INSERT INTO records (user_id, title, started_at)
       VALUES ($1, $2, $3)
       RETURNING ${RECORD_COLUMNS}`,
      [userId, data.title, data.startedAt ?? new Date().toISOString()],
    );
    return toRecord(row);
  }

  async end(userId: string, id: string, endedAt: string | null = null) {
    if (!isValidId(id)) {
      return null;
    }

    // endedAt が来なければ今の時刻。日時として読めない値も今の時刻にする
    const endedAtValue = endedAt && isValidDate(endedAt) ? endedAt : null;

    const [row] = await this.db.query<RecordRow>(
      `UPDATE records SET ended_at = COALESCE($2::timestamptz, now())
       WHERE id = $1 AND user_id = $3
       RETURNING ${RECORD_COLUMNS}`,
      [id, endedAtValue, userId],
    );
    return row ? toRecord(row) : null;
  }

  async updateDetails(
    userId: string,
    id: string,
    data: {
      story?: string | null;
      tags?: string[];
    },
  ) {
    if (!isValidId(id)) {
      return null;
    }

    // undefined の項目は変更しない（null は「消す」として保存する）
    const [row] = await this.db.query<RecordRow>(
      `UPDATE records SET
         story = CASE WHEN $2 THEN $3 ELSE story END,
         tags  = CASE WHEN $4 THEN $5::text[] ELSE tags END
       WHERE id = $1 AND user_id = $6
       RETURNING ${RECORD_COLUMNS}`,
      [
        id,
        data.story !== undefined,
        data.story ?? null,
        data.tags !== undefined,
        data.tags ?? [],
        userId,
      ],
    );
    return row ? toRecord(row) : null;
  }

  async addLocation(
    userId: string,
    recordId: string,
    data: {
      latitude: number;
      longitude: number;
      recordedAt: string;
    },
  ) {
    if (!isValidId(recordId)) {
      return null;
    }

    // 記録が無い（または他の人の記録）なら何も入らず null を返す
    const [row] = await this.db.query<LocationRow>(
      `INSERT INTO record_locations (record_id, latitude, longitude, recorded_at)
       SELECT id, $2, $3, $4 FROM records WHERE id = $1 AND user_id = $5
       RETURNING ${LOCATION_COLUMNS}`,
      [recordId, data.latitude, data.longitude, data.recordedAt, userId],
    );
    return row ? toLocation(row) : null;
  }

  /**
   * 座標をまとめて追加する（オフラインでためたGPSログの一括送信用）。
   *
   * 通信が途中で切れて同じ座標が再送されても二重に入らないよう、
   * 同じ記録・同じ時刻・同じ緯度経度の行が既にあればスキップする。
   * 記録が無い（または他の人の記録）なら何も入らない。
   */
  async addLocations(
    userId: string,
    recordId: string,
    locations: {
      latitude: number;
      longitude: number;
      recordedAt: string;
    }[],
  ): Promise<{ inserted: number }> {
    if (!isValidId(recordId) || !Array.isArray(locations)) {
      return { inserted: 0 };
    }

    const valid = locations
      .slice(0, MAX_BULK_LOCATIONS)
      .filter(
        (location) =>
          location != null &&
          Number.isFinite(Number(location.latitude)) &&
          Number.isFinite(Number(location.longitude)) &&
          Math.abs(Number(location.latitude)) <= 90 &&
          Math.abs(Number(location.longitude)) <= 180 &&
          isValidDate(location.recordedAt),
      );

    if (valid.length === 0) {
      return { inserted: 0 };
    }

    const rows = await this.db.query<{ id: string }>(
      `INSERT INTO record_locations (record_id, latitude, longitude, recorded_at)
       SELECT r.id, p.latitude, p.longitude, p.recorded_at
       FROM records r
       CROSS JOIN (
         SELECT DISTINCT latitude, longitude, recorded_at
         FROM unnest($2::float8[], $3::float8[], $4::timestamptz[])
           AS u (latitude, longitude, recorded_at)
       ) p
       WHERE r.id = $1
         AND r.user_id = $5
         AND NOT EXISTS (
           SELECT 1 FROM record_locations l
           WHERE l.record_id = r.id
             AND l.recorded_at = p.recorded_at
             AND l.latitude = p.latitude
             AND l.longitude = p.longitude
         )
       RETURNING id`,
      [
        recordId,
        valid.map((location) => Number(location.latitude)),
        valid.map((location) => Number(location.longitude)),
        valid.map((location) => location.recordedAt),
        userId,
      ],
    );

    return { inserted: rows.length };
  }

  /** 自分の記録か、誰かが投稿した記録のルートを返す */
  async findLocations(userId: string, recordId: string) {
    if (!isValidId(recordId)) {
      return [];
    }

    const rows = await this.db.query<LocationRow>(
      `SELECT l.id, l.record_id, l.latitude, l.longitude, l.recorded_at
       FROM record_locations l
       JOIN records r ON r.id = l.record_id
       WHERE l.record_id = $1
         AND (${VISIBLE_TO_USER})
       ORDER BY l.recorded_at, l.id`,
      [recordId, userId],
    );
    return rows.map(toLocation);
  }
}
