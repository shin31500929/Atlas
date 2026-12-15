import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

/** お気に入りの状態（POST / DELETE /posts/:id/favorite が返す形） */
export type FavoriteStatus = {
  postId: string;
  favorited: boolean;
  /** その投稿をお気に入りしている人数 */
  favoriteCount: number;
};

/** お気に入り一覧の1件ぶん（投稿 + お気に入りした日時） */
export type FavoritePost = {
  id: string;
  content: string;
  imagePath: string | null;
  likeCount: number;
  liked: boolean;
  createdAt: string;
  trip: unknown;
  favoritedAt: string;
};

type FavoritePostRow = {
  id: string;
  content: string;
  image_path: string | null;
  like_count: number;
  liked: boolean;
  created_at: Date;
  trip: unknown;
  favorited_at: Date;
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const isValidId = (id: string) => /^\d+$/.test(id);

const toNonNegativeInt = (input: number | undefined, fallback: number) =>
  input !== undefined && Number.isInteger(input) && input >= 0
    ? input
    : fallback;

@Injectable()
export class FavoritesService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * お気に入りに登録する。
   * すでに登録済みなら何もしない（user_id + post_id が一意なので二重登録されない）。
   */
  async add(userId: string, postId: string): Promise<FavoriteStatus> {
    await this.ensurePostExists(postId);
    await this.db.query(
      `INSERT INTO favorites (user_id, post_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, post_id) DO NOTHING`,
      [userId, postId],
    );
    return this.status(userId, postId);
  }

  /** お気に入りを解除する。登録されていなくてもエラーにはしない */
  async remove(userId: string, postId: string): Promise<FavoriteStatus> {
    await this.ensurePostExists(postId);
    await this.db.query(
      'DELETE FROM favorites WHERE user_id = $1 AND post_id = $2',
      [userId, postId],
    );
    return this.status(userId, postId);
  }

  /** 1件の投稿について、自分がお気に入りしているかと人数を返す */
  async status(userId: string, postId: string): Promise<FavoriteStatus> {
    const [row] = await this.db.query<{
      favorited: boolean;
      favorite_count: string | number;
    }>(
      `SELECT
         EXISTS (
           SELECT 1 FROM favorites WHERE user_id = $1 AND post_id = $2
         ) AS favorited,
         (SELECT count(*) FROM favorites WHERE post_id = $2) AS favorite_count`,
      [userId, postId],
    );
    return {
      postId,
      favorited: Boolean(row?.favorited),
      favoriteCount: Number(row?.favorite_count ?? 0),
    };
  }

  /** 自分がお気に入りした投稿を、お気に入りした新しい順に返す */
  async list(
    userId: string,
    options: { limit?: number; offset?: number } = {},
  ): Promise<FavoritePost[]> {
    const limit = Math.min(
      toNonNegativeInt(options.limit, DEFAULT_LIMIT),
      MAX_LIMIT,
    );
    const offset = toNonNegativeInt(options.offset, 0);

    const rows = await this.db.query<FavoritePostRow>(
      `SELECT p.id, p.content, p.image_path, p.like_count, p.liked,
              p.created_at, p.trip, f.created_at AS favorited_at
       FROM favorites f
       JOIN posts p ON p.id = f.post_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC, f.id DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );

    return rows.map((row) => ({
      id: String(row.id),
      content: row.content,
      imagePath: row.image_path,
      likeCount: row.like_count,
      liked: row.liked,
      createdAt: row.created_at.toISOString(),
      trip: row.trip,
      favoritedAt: row.favorited_at.toISOString(),
    }));
  }

  /**
   * 渡した投稿のうち、お気に入り済みのものの id を返す。
   * タイムラインの1ページぶんの🔖の状態を、1回の問い合わせでまとめて調べる用。
   */
  async favoritedPostIds(userId: string, postIds: string[]): Promise<string[]> {
    const ids = [...new Set(postIds.filter(isValidId))].slice(0, MAX_LIMIT);
    if (ids.length === 0) return [];

    const rows = await this.db.query<{ post_id: string }>(
      `SELECT post_id FROM favorites
       WHERE user_id = $1 AND post_id = ANY($2::bigint[])`,
      [userId, ids],
    );
    return rows.map((row) => String(row.post_id));
  }

  private async ensurePostExists(postId: string) {
    const rows = isValidId(postId)
      ? await this.db.query('SELECT 1 FROM posts WHERE id = $1', [postId])
      : [];

    if (rows.length === 0) {
      throw new NotFoundException('Post not found');
    }
  }
}
