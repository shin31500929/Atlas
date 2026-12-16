import { Injectable, NotFoundException } from '@nestjs/common';
import { unlink } from 'fs/promises';
import { basename, join } from 'path';
import { DatabaseService } from '../database/database.service';
import type { PublicUser } from '../users/users.service';
import {
  toMoment,
  type MomentData,
  type MomentRow,
} from '../records/moments.service';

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
  /** 投稿したユーザー。ログイン機能より前の投稿は null */
  author: PublicUser | null;
  /** ログイン中のユーザー自身の投稿か */
  isMine: boolean;
};

export type PostRow = {
  id: string;
  content: string;
  image_path: string | null;
  like_count: number;
  liked: boolean;
  created_at: Date;
  trip: PostTrip | null;
  user_id: string | null;
  author_username: string | null;
  author_name: string | null;
  author_avatar_url: string | null;
};

/** p = posts, u = users（作者）を JOIN したときの SELECT 列 */
export const POST_COLUMNS =
  'p.id, p.content, p.image_path, p.like_count, p.liked, p.created_at, p.trip, p.user_id, ' +
  'u.username AS author_username, u.name AS author_name, u.avatar_url AS author_avatar_url';

/** INSERT / UPDATE ... RETURNING * の結果に、作者の情報を付けて返す SELECT */
const withAuthor = (statement: string) =>
  `WITH p AS (${statement})
   SELECT ${POST_COLUMNS} FROM p LEFT JOIN users u ON u.id = p.user_id`;

export const toPost = (row: PostRow, viewerId: string): Post => ({
  id: String(row.id),
  content: row.content,
  imagePath: row.image_path,
  likeCount: row.like_count,
  liked: row.liked,
  createdAt: row.created_at.toISOString(),
  trip: row.trip,
  author:
    row.user_id != null && row.author_username != null
      ? {
          id: String(row.user_id),
          username: row.author_username,
          name: row.author_name ?? row.author_username,
          avatarUrl: row.author_avatar_url,
        }
      : null,
  isMine: row.user_id != null && String(row.user_id) === viewerId,
});

/** 投稿詳細に付ける移動記録の情報（records テーブルから引く） */
export type PostRecordSummary = {
  id: string;
  title: string;
  story: string | null;
  tags: string[];
  startedAt: string;
  endedAt: string | null;
};

/** GET /posts/:id が返す形。一覧の Post に、紐づく移動記録の詳細を足したもの */
export type PostDetail = Post & {
  /** trip.recordId の記録がまだ残っていれば入る。無ければ null */
  record: PostRecordSummary | null;
};

type PostDetailRow = PostRow & {
  record_id: string | null;
  record_title: string | null;
  record_story: string | null;
  record_tags: string[] | null;
  record_started_at: Date | null;
  record_ended_at: Date | null;
};

/** 投稿 → 元の移動記録 を結ぶ JOIN（recordId が数字のときだけ）。検索でも使う */
export const JOIN_POST_RECORD = `
  LEFT JOIN records r
    ON (p.trip->>'recordId') ~ '^[0-9]+$'
   AND r.id = (p.trip->>'recordId')::bigint
`;

export type FindPostsOptions = {
  limit?: number;
  offset?: number;
  liked?: boolean;
  /** true で自分の投稿だけ（プロフィール画面） */
  mine?: boolean;
};

/** プロフィールに出す、記録中の投稿（タイムラインには出さない） */
export type ProfileMoment = MomentData & {
  /** どの移動記録の投稿か（記録のタイトル） */
  recordTitle: string;
};

/**
 * プロフィールの「投稿」タブの1件。
 * タイムラインの投稿（post）と、記録中の投稿（moment）を新しい順に混ぜて返す。
 */
export type ProfileFeedItem =
  { type: 'post'; post: Post } | { type: 'moment'; moment: ProfileMoment };

type ProfileFeedKeyRow = { kind: 'post' | 'moment'; id: string };

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export const isValidId = (id: string) => /^\d+$/.test(id);

export const toNonNegativeInt = (input: number, fallback: number) =>
  Number.isInteger(input) && input >= 0 ? input : fallback;

@Injectable()
export class PostsService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * 投稿の一覧を新しい順に返す（タイムライン・プロフィールのタブで使う）。
   * 全件を一度に返さないよう、limit は最大 100 件に抑える。
   * liked を指定すると、いいね済み（true）/ 未いいね（false）の投稿だけに絞る。
   * mine: true なら viewerId（ログイン中のユーザー）の投稿だけに絞る。
   */
  async findAll(viewerId: string, options: FindPostsOptions = {}) {
    const limit = Math.min(
      toNonNegativeInt(options.limit ?? DEFAULT_LIMIT, DEFAULT_LIMIT),
      MAX_LIMIT,
    );
    const offset = toNonNegativeInt(options.offset ?? 0, 0);

    const params: unknown[] = [limit, offset];
    const conditions: string[] = [];

    if (typeof options.liked === 'boolean') {
      params.push(options.liked);
      conditions.push(`p.liked = $${params.length}`);
    }

    if (options.mine) {
      params.push(viewerId);
      conditions.push(`p.user_id = $${params.length}`);
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await this.db.query<PostRow>(
      `SELECT ${POST_COLUMNS}
       FROM posts p LEFT JOIN users u ON u.id = p.user_id
       ${where}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $1 OFFSET $2`,
      params,
    );
    return rows.map((row) => toPost(row, viewerId));
  }

  /**
   * プロフィールの「投稿」タブ用。自分の投稿を新しい順に返す。
   * タイムラインの投稿に加えて、タイムラインには出さない
   * 記録中の投稿（写真・動画・コメント）も混ぜる。
   */
  async findProfileFeed(
    viewerId: string,
    options: { limit?: number; offset?: number } = {},
  ): Promise<ProfileFeedItem[]> {
    const limit = Math.min(
      toNonNegativeInt(options.limit ?? DEFAULT_LIMIT, DEFAULT_LIMIT),
      MAX_LIMIT,
    );
    const offset = toNonNegativeInt(options.offset ?? 0, 0);

    // 1. 2種類の投稿を時刻順に並べて、このページに入るものを決める
    const keys = await this.db.query<ProfileFeedKeyRow>(
      `SELECT kind, id FROM (
         SELECT 'post' AS kind, p.id, p.created_at AS at
         FROM posts p WHERE p.user_id = $1
         UNION ALL
         SELECT 'moment' AS kind, m.id, m.recorded_at AS at
         FROM record_moments m
         JOIN records r ON r.id = m.record_id
         WHERE r.user_id = $1
       ) feed
       ORDER BY at DESC, kind DESC, id DESC
       LIMIT $2 OFFSET $3`,
      [viewerId, limit, offset],
    );
    if (keys.length === 0) {
      return [];
    }

    const postIds = keys.filter((k) => k.kind === 'post').map((k) => k.id);
    const momentIds = keys.filter((k) => k.kind === 'moment').map((k) => k.id);

    // 2. 中身を取る
    const [postRows, momentRows] = await Promise.all([
      postIds.length > 0
        ? this.db.query<PostRow>(
            `SELECT ${POST_COLUMNS}
             FROM posts p LEFT JOIN users u ON u.id = p.user_id
             WHERE p.id = ANY($1::bigint[])`,
            [postIds],
          )
        : Promise.resolve([] as PostRow[]),
      momentIds.length > 0
        ? this.db.query<MomentRow & { record_title: string | null }>(
            `SELECT m.id, m.record_id, m.client_id, m.comment, m.media_path,
                    m.media_type, m.latitude, m.longitude, m.recorded_at,
                    r.title AS record_title
             FROM record_moments m
             JOIN records r ON r.id = m.record_id
             WHERE m.id = ANY($1::bigint[]) AND r.user_id = $2`,
            [momentIds, viewerId],
          )
        : Promise.resolve(
            [] as (MomentRow & { record_title: string | null })[],
          ),
    ]);

    const posts = new Map(postRows.map((row) => [String(row.id), row]));
    const moments = new Map(momentRows.map((row) => [String(row.id), row]));

    const items: ProfileFeedItem[] = [];
    for (const key of keys) {
      if (key.kind === 'post') {
        const row = posts.get(String(key.id));
        if (row) items.push({ type: 'post', post: toPost(row, viewerId) });
      } else {
        const row = moments.get(String(key.id));
        if (row) {
          items.push({
            type: 'moment',
            moment: { ...toMoment(row), recordTitle: row.record_title ?? '' },
          });
        }
      }
    }
    return items;
  }

  /**
   * 投稿を1件、詳しく取る（issue #27）。
   * 移動記録から投稿されたものは、記録のタイトル・ストーリー・タグも一緒に返す。
   * （投稿された記録は、投稿を見られる人なら誰でも見られる）
   */
  async findOne(viewerId: string, id: string): Promise<PostDetail> {
    const [row] = isValidId(id)
      ? await this.db.query<PostDetailRow>(
          `SELECT ${POST_COLUMNS},
                  r.id AS record_id, r.title AS record_title,
                  r.story AS record_story, r.tags AS record_tags,
                  r.started_at AS record_started_at,
                  r.ended_at AS record_ended_at
           FROM posts p
           LEFT JOIN users u ON u.id = p.user_id
           ${JOIN_POST_RECORD}
           WHERE p.id = $1`,
          [id],
        )
      : [];

    if (!row) {
      throw new NotFoundException('Post not found');
    }

    return {
      ...toPost(row, viewerId),
      record:
        row.record_id !== null && row.record_started_at
          ? {
              id: String(row.record_id),
              title: row.record_title ?? '',
              story: row.record_story,
              tags: row.record_tags ?? [],
              startedAt: row.record_started_at.toISOString(),
              endedAt: row.record_ended_at
                ? row.record_ended_at.toISOString()
                : null,
            }
          : null,
    };
  }

  async create(
    userId: string,
    data: { content: string; trip?: PostTrip | string },
    image?: Express.Multer.File,
  ) {
    const trip = this.normalizeTrip(data.trip);
    const [row] = await this.db.query<PostRow>(
      withAuthor(
        `INSERT INTO posts (user_id, content, image_path, trip)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
      ),
      [
        userId,
        data.content ?? '',
        image ? `/posts/${image.filename}` : null,
        trip ? JSON.stringify(trip) : null,
      ],
    );
    return toPost(row, userId);
  }

  /**
   * 自分の投稿を削除する。他人の投稿・無い投稿は 404（他人の投稿があるかどうかも見せない）。
   * いいね・お気に入りは ON DELETE CASCADE で一緒に消える。画像ファイルも消す。
   */
  async remove(userId: string, id: string): Promise<void> {
    const [row] = isValidId(id)
      ? await this.db.query<{ image_path: string | null }>(
          `DELETE FROM posts WHERE id = $1 AND user_id = $2
           RETURNING image_path`,
          [id, userId],
        )
      : [];

    if (!row) {
      throw new NotFoundException('Post not found');
    }

    if (row.image_path) {
      // multer の保存先（./uploads/posts）と同じ場所。ファイル名以外は使わない
      await unlink(join('uploads', 'posts', basename(row.image_path))).catch(
        () => undefined,
      );
    }
  }

  async like(viewerId: string, id: string) {
    return this.updateLike(
      viewerId,
      id,
      `UPDATE posts SET like_count = like_count + 1, liked = true
       WHERE id = $1
       RETURNING *`,
    );
  }

  async unlike(viewerId: string, id: string) {
    return this.updateLike(
      viewerId,
      id,
      `UPDATE posts SET like_count = GREATEST(like_count - 1, 0), liked = false
       WHERE id = $1
       RETURNING *`,
    );
  }

  private async updateLike(viewerId: string, id: string, sql: string) {
    const [row] = isValidId(id)
      ? await this.db.query<PostRow>(withAuthor(sql), [id])
      : [];

    if (!row) {
      throw new NotFoundException('Post not found');
    }

    return toPost(row, viewerId);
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
