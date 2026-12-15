import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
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
 */
export type SearchScope = 'all' | 'tag' | 'place';

export type SearchPostsOptions = {
  q?: string;
  match?: SearchMatch;
  scope?: SearchScope;
  limit?: number;
  offset?: number;
};

export type TagCount = { tag: string; count: number };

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

/** 投稿 → 元の移動記録 を結ぶ JOIN（recordId が数字のときだけ） */
const JOIN_RECORD = `
  LEFT JOIN records r
    ON (p.trip->>'recordId') ~ '^[0-9]+$'
   AND r.id = (p.trip->>'recordId')::bigint
`;

const PREFIXED_POST_COLUMNS = POST_COLUMNS.split(',')
  .map((column) => `p.${column.trim()}`)
  .join(', ');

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
 * ユーザー検索は users テーブルができてから（ログイン機能のあと）追加する。
 */
@Injectable()
export class SearchService {
  constructor(private readonly db: DatabaseService) {}

  async searchPosts(options: SearchPostsOptions = {}): Promise<Post[]> {
    const raw = normalizeQuery(options.q);
    const scope: SearchScope = raw.startsWith('#')
      ? 'tag'
      : (options.scope ?? 'all');
    const q = scope === 'tag' ? raw.replace(/^#+/, '').trim() : raw;

    if (!q) {
      return [];
    }

    const limit = clampLimit(options.limit, SEARCH_MAX_LIMIT);
    const offset = toNonNegativeInt(options.offset ?? 0, 0);
    const exact = options.match === 'exact';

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
      scope === 'tag'
        ? tagCondition
        : scope === 'place'
          ? placeCondition
          : exact
            ? `(lower(p.content) = $3 OR ${placeCondition} OR ${tagCondition})`
            : `(p.content ILIKE $3 OR ${placeCondition} OR ${tagCondition})`;

    const rows = await this.db.query<PostRow>(
      `SELECT ${PREFIXED_POST_COLUMNS}
       FROM posts p
       ${JOIN_RECORD}
       WHERE ${where}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $1 OFFSET $2`,
      params,
    );

    return rows.map(toPost);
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
         ${JOIN_RECORD}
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
