import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

/** 投稿に紐づく移動記録のサマリ（タイムラインのカード表示に使う） */
export type PostTrip = {
  recordId: string | null;
  distanceKm: number;
  maxSpeedKmh: number;
  elapsedMs: number;
  /** ISO 8601 */
  startedAt: string;
  tags: string[];
};

export type Post = {
  id: string;
  content: string;
  imagePath: string | null;
  likeCount: number;
  liked: boolean;
  createdAt: string;
  /** 移動記録から投稿されたものだけ入る。普通の投稿は null */
  trip: PostTrip | null;
};

type PostRow = {
  id: string;
  content: string;
  image_path: string | null;
  like_count: number;
  liked: boolean;
  created_at: Date;
  trip: PostTrip | null;
};

const POST_COLUMNS =
  'id, content, image_path, like_count, liked, created_at, trip';

const toPost = (row: PostRow): Post => ({
  id: String(row.id),
  content: row.content,
  imagePath: row.image_path,
  likeCount: row.like_count,
  liked: row.liked,
  createdAt: row.created_at.toISOString(),
  trip: row.trip,
});

export type FindPostsOptions = {
  limit?: number;
  offset?: number;
  liked?: boolean;
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const isValidId = (id: string) => /^\d+$/.test(id);

const toNonNegativeInt = (input: number, fallback: number) =>
  Number.isInteger(input) && input >= 0 ? input : fallback;

@Injectable()
export class PostsService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * 投稿の一覧を新しい順に返す（タイムライン・プロフィールのタブで使う）。
   * 全件を一度に返さないよう、limit は最大 100 件に抑える。
   * liked を指定すると、いいね済み（true）/ 未いいね（false）の投稿だけに絞る。
   */
  async findAll(options: FindPostsOptions = {}) {
    const limit = Math.min(
      toNonNegativeInt(options.limit ?? DEFAULT_LIMIT, DEFAULT_LIMIT),
      MAX_LIMIT,
    );
    const offset = toNonNegativeInt(options.offset ?? 0, 0);

    const params: unknown[] = [limit, offset];
    let where = '';

    if (typeof options.liked === 'boolean') {
      params.push(options.liked);
      where = `WHERE liked = $${params.length}`;
    }

    const rows = await this.db.query<PostRow>(
      `SELECT ${POST_COLUMNS} FROM posts
       ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $1 OFFSET $2`,
      params,
    );
    return rows.map(toPost);
  }

  async create(
    data: { content: string; trip?: PostTrip | string },
    image?: Express.Multer.File,
  ) {
    const trip = this.normalizeTrip(data.trip);
    const [row] = await this.db.query<PostRow>(
      `INSERT INTO posts (content, image_path, trip)
       VALUES ($1, $2, $3)
       RETURNING ${POST_COLUMNS}`,
      [
        data.content ?? '',
        image ? `/posts/${image.filename}` : null,
        trip ? JSON.stringify(trip) : null,
      ],
    );
    return toPost(row);
  }

  async like(id: string) {
    return this.updateLike(
      id,
      `UPDATE posts SET like_count = like_count + 1, liked = true
       WHERE id = $1
       RETURNING ${POST_COLUMNS}`,
    );
  }

  async unlike(id: string) {
    return this.updateLike(
      id,
      `UPDATE posts SET like_count = GREATEST(like_count - 1, 0), liked = false
       WHERE id = $1
       RETURNING ${POST_COLUMNS}`,
    );
  }

  private async updateLike(id: string, sql: string) {
    const [row] = isValidId(id) ? await this.db.query<PostRow>(sql, [id]) : [];

    if (!row) {
      throw new NotFoundException('Post not found');
    }

    return toPost(row);
  }

  /**
   * trip を整える。
   * 画像つき投稿は multipart で飛んでくるので、その場合 trip は
   * JSON 文字列になる。オブジェクトでも文字列でも受け取れるようにしておく。
   */
  private normalizeTrip(raw: PostTrip | string | undefined): PostTrip | null {
    if (!raw) {
      return null;
    }

    let value: unknown = raw;

    if (typeof raw === 'string') {
      try {
        value = JSON.parse(raw);
      } catch {
        return null;
      }
    }

    const trip = value as Partial<PostTrip> | null;

    if (!trip || typeof trip !== 'object') {
      return null;
    }

    const toNumber = (input: unknown): number => {
      const num = Number(input);
      return Number.isFinite(num) ? num : 0;
    };

    return {
      recordId: trip.recordId ? String(trip.recordId) : null,
      distanceKm: toNumber(trip.distanceKm),
      maxSpeedKmh: toNumber(trip.maxSpeedKmh),
      elapsedMs: toNumber(trip.elapsedMs),
      startedAt:
        typeof trip.startedAt === 'string' && trip.startedAt.length > 0
          ? trip.startedAt
          : new Date().toISOString(),
      tags: Array.isArray(trip.tags)
        ? trip.tags.filter((tag): tag is string => typeof tag === 'string')
        : [],
    };
  }
}
