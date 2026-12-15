import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import type { PublicUser } from '../users/users.service';
import {
  JOIN_POST_RECORD,
  POST_COLUMNS,
  toNonNegativeInt,
  toPost,
  type Post,
  type PostRow,
} from '../posts/posts.service';

/**
 * 一致のしかた。
 * - partial: 部分一致（既定）。「京」で「東京タワー」もヒットする
 * - exact: 完全一致。タグや記録タイトルがぴったり同じものだけ
 * どちらも大文字・小文字は区別しない。
 */
export type SearchMatch = 'partial' | 'exact';

/**
 * どこを探すか。
 * - all: 本文・タグ・場所（既定）
 * - tag: タグだけ（q が「#」で始まるときも tag になる）
 * - place: 場所（移動記録のタイトル・ストーリー）だけ ＝ 地名検索
 * - author: そのユーザー名（username）の人の投稿だけ（ユーザー検索の結果から開く）。常に完全一致
 */
export type SearchScope = 'all' | 'tag' | 'place' | 'author';

export type SearchPostsOptions = {
  q?: string;
  match?: SearchMatch;
  scope?: SearchScope;
  limit?: number;
  offset?: number;
};

export type TagCount = { tag: string; count: number };

export type SearchUsersOptions = {
  q?: string;
  match?: SearchMatch;
  limit?: number;
  offset?: number;
};

type UserSearchRow = {
  id: string;
  username: string;
  name: string;
  avatar_url: string | null;
};

export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_MAX_LIMIT = 50;
/** これより長い検索語は切り詰める（重いクエリを防ぐ） */
export const SEARCH_MAX_QUERY_LENGTH = 100;

/** LIKE の特殊文字（% _ \）をそのまま探せるようにエスケープする */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

/** 検索語を整える。前後の空白を除き、長すぎる分は切る */
export const normalizeQuery = (raw: unknown): string =>
  typeof raw === 'string' ? raw.trim().slice(0, SEARCH_MAX_QUERY_LENGTH) : '';

const clampLimit = (limit: number | undefined, max: number) =>
  Math.min(
    Math.max(
      toNonNegativeInt(limit ?? SEARCH_DEFAULT_LIMIT, SEARCH_DEFAULT_LIMIT),
      1,
    ),
    max,
  );

/**
 * 投稿に付いたタグ（移動記録のタグ）を1行ずつに展開するサブクエリ。
 * 投稿時に保存した trip.tags と、元の記録（records.tags）の両方を見る。
 */
const TAGS_OF_POST = `
  SELECT t FROM jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(p.trip->'tags') = 'array'
         THEN p.trip->'tags' ELSE '[]'::jsonb END
  ) AS t
  UNION
  SELECT unnest(COALESCE(r.tags, '{}'))
`;

/**
 * 検索（issue #28）。
 *
 *   検索文字列 → SearchController → SearchService → Postgres → 結果
 *
 * - 「#」で始まる語、または scope=tag はタグ検索（#ドライブ → タグ「ドライブ」）
 * - scope=place は地名検索（移動記録のタイトル・ストーリーだけ）
 * - それ以外はキーワード検索。投稿本文・タグ・場所（移動記録のタイトルとストーリー）を探す
 * - 大文字・小文字は区別しない（ILIKE / lower）
 * - 並び順は新しい投稿から（一覧APIと同じ）
 * - limit / offset でページ送り（limit は最大 50）
 *
 * ユーザー検索は username / name を探す（searchUsers）。
 */
@Injectable()
export class SearchService {
  constructor(private readonly db: DatabaseService) {}

  async searchPosts(
    viewerId: string,
    options: SearchPostsOptions = {},
  ): Promise<Post[]> {
    const raw = normalizeQuery(options.q);
    // @hanako のような入力は author 検索のときだけ @ を外す
    const scope: SearchScope = raw.startsWith('#')
      ? 'tag'
      : (options.scope ?? 'all');
    const q =
      scope === 'tag'
        ? raw.replace(/^#+/, '').trim()
        : scope === 'author'
          ? raw.replace(/^@+/, '').trim()
          : raw;

    if (!q) {
      return [];
    }

    const limit = clampLimit(options.limit, SEARCH_MAX_LIMIT);
    const offset = toNonNegativeInt(options.offset ?? 0, 0);
    const exact = options.match === 'exact' || scope === 'author';

    // $3 は検索語。部分一致なら %語%、完全一致なら小文字にした語そのもの
    const params: unknown[] = [
      limit,
      offset,
      exact ? q.toLowerCase() : `%${escapeLike(q)}%`,
    ];

    const tagCondition = exact
      ? `EXISTS (SELECT 1 FROM (${TAGS_OF_POST}) tags(t) WHERE lower(t) = $3)`
      : `EXISTS (SELECT 1 FROM (${TAGS_OF_POST}) tags(t) WHERE t ILIKE $3)`;

    const placeCondition = exact
      ? 'lower(r.title) = $3'
      : '(r.title ILIKE $3 OR r.story ILIKE $3)';

    const where =
      scope === 'author'
        ? 'lower(u.username) = $3'
        : scope === 'tag'
          ? tagCondition
          : scope === 'place'
            ? placeCondition
            : exact
              ? `(lower(p.content) = $3 OR ${placeCondition} OR ${tagCondition})`
              : `(p.content ILIKE $3 OR ${placeCondition} OR ${tagCondition})`;

    const rows = await this.db.query<PostRow>(
      `SELECT ${POST_COLUMNS}
       FROM posts p
       LEFT JOIN users u ON u.id = p.user_id
       ${JOIN_POST_RECORD}
       WHERE ${where}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $1 OFFSET $2`,
      params,
    );

    return rows.map((row) => toPost(row, viewerId));
  }

  /**
   * ユーザー検索（GET /search/users?q=hanako）。
   * ユーザー名（@の後ろ）と表示名を、大文字・小文字を区別せずに探す。
   * 並び順は ユーザー名が完全一致 → ユーザー名が前方一致 → その他、の順で、同じならユーザー名順。
   * メールアドレスは返さない。
   */
  async searchUsers(options: SearchUsersOptions = {}): Promise<PublicUser[]> {
    const q = normalizeQuery(options.q).replace(/^@+/, '').trim();

    if (!q) {
      return [];
    }

    const limit = clampLimit(options.limit, SEARCH_MAX_LIMIT);
    const offset = toNonNegativeInt(options.offset ?? 0, 0);
    const exact = options.match === 'exact';
    const escaped = escapeLike(q);

    const rows = await this.db.query<UserSearchRow>(
      `SELECT id, username, name, avatar_url
       FROM users
       WHERE ${
         exact
           ? 'lower(username) = lower($3) OR lower(name) = lower($3)'
           : 'username ILIKE $4 OR name ILIKE $4'
       }
       ORDER BY
         CASE
           WHEN lower(username) = lower($3) THEN 0
           WHEN username ILIKE $5 THEN 1
           ELSE 2
         END,
         lower(username) ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset, q, `%${escaped}%`, `${escaped}%`],
    );

    return rows.map((row) => ({
      id: String(row.id),
      username: row.username,
      name: row.name,
      avatarUrl: row.avatar_url,
    }));
  }

  /**
   * よく使われているタグを、使われている投稿の多い順に返す。
   * q を渡すとその文字を含むタグだけにする（入力中の候補表示に使う）。
   */
  async searchTags(
    options: { q?: string; limit?: number } = {},
  ): Promise<TagCount[]> {
    const q = normalizeQuery(options.q).replace(/^#+/, '').trim();
    const limit = clampLimit(options.limit, SEARCH_MAX_LIMIT);
    const params: unknown[] = [limit];
    let filter = '';

    if (q) {
      params.push(`%${escapeLike(q)}%`);
      filter = 'WHERE tag ILIKE $2';
    }

    const rows = await this.db.query<{ tag: string; count: string | number }>(
      // 「Drive」と「drive」は同じタグとして数える（表示はどちらか一方）
      `SELECT MIN(tag) AS tag, COUNT(DISTINCT post_id) AS count
       FROM (
         SELECT p.id AS post_id, t AS tag
         FROM posts p
         ${JOIN_POST_RECORD}
         CROSS JOIN LATERAL (${TAGS_OF_POST}) tags(t)
       ) post_tags
       ${filter}
       GROUP BY lower(tag)
       ORDER BY count DESC, MIN(tag) ASC
       LIMIT $1`,
      params,
    );

    return rows.map((row) => ({ tag: row.tag, count: Number(row.count) }));
  }
}
