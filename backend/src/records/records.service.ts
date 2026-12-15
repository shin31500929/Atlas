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

  async findAll() {
    const rows = await this.db.query<RecordRow>(
      `SELECT ${RECORD_COLUMNS} FROM records ORDER BY started_at DESC, id DESC`,
    );
    return rows.map(toRecord);
  }

  async create(data: { title: string; startedAt: string }) {
    const [row] = await this.db.query<RecordRow>(
      `INSERT INTO records (title, started_at)
       VALUES ($1, $2)
       RETURNING ${RECORD_COLUMNS}`,
      [data.title, data.startedAt ?? new Date().toISOString()],
    );
    return toRecord(row);
  }

  async end(id: string) {
    if (!isValidId(id)) {
      return null;
    }

    const [row] = await this.db.query<RecordRow>(
      `UPDATE records SET ended_at = now()
       WHERE id = $1
       RETURNING ${RECORD_COLUMNS}`,
      [id],
    );
    return row ? toRecord(row) : null;
  }

  async updateDetails(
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
       WHERE id = $1
       RETURNING ${RECORD_COLUMNS}`,
      [
        id,
        data.story !== undefined,
        data.story ?? null,
        data.tags !== undefined,
        data.tags ?? [],
      ],
    );
    return row ? toRecord(row) : null;
  }

  async addLocation(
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

    // 記録が無ければ何も入らず null を返す
    const [row] = await this.db.query<LocationRow>(
      `INSERT INTO record_locations (record_id, latitude, longitude, recorded_at)
       SELECT id, $2, $3, $4 FROM records WHERE id = $1
       RETURNING ${LOCATION_COLUMNS}`,
      [recordId, data.latitude, data.longitude, data.recordedAt],
    );
    return row ? toLocation(row) : null;
  }

  async findLocations(recordId: string) {
    if (!isValidId(recordId)) {
      return [];
    }

    const rows = await this.db.query<LocationRow>(
      `SELECT ${LOCATION_COLUMNS} FROM record_locations
       WHERE record_id = $1
       ORDER BY recorded_at, id`,
      [recordId],
    );
    return rows.map(toLocation);
  }
}
