import type { PublicUser } from "./auth";
import { apiClient } from "./client";
import type { Post } from "./posts";

/**
 * 検索API（issue #28）を呼ぶ関数。
 *
 *   SearchScreen → src/api/search.ts → GET /search/... → Postgres
 *
 * - 大文字・小文字は区別しない
 * - 既定は部分一致。match: "exact" で完全一致
 * - 「#」で始まる語はタグ検索になる
 * - 並び順は新しい投稿から
 */

export type SearchMatch = "partial" | "exact";

/**
 * どこを探すか。
 * all: 本文・タグ・場所 / tag: タグだけ / place: 地名（記録のタイトル・ストーリー）だけ
 * author: q のユーザー名の人の投稿だけ（ユーザー検索の結果から開く）
 */
export type SearchScope = "all" | "tag" | "place" | "author";

export type SearchPostsParams = {
  q: string;
  match?: SearchMatch;
  scope?: SearchScope;
  /** 1回で取る件数（サーバー側で最大50） */
  limit?: number;
  offset?: number;
};

/** 検索結果1ページあたりの件数 */
export const SEARCH_PAGE_SIZE = 20;

export const searchPosts = async ({
  q,
  match = "partial",
  scope = "all",
  limit = SEARCH_PAGE_SIZE,
  offset = 0,
}: SearchPostsParams): Promise<Post[]> => {
  const response = await apiClient.get<Post[]>("/search/posts", {
    params: { q, match, scope, limit, offset },
  });
  return response.data;
};

export type TagCount = { tag: string; count: number };

/** よく使われているタグ。q を渡すとその文字を含むタグだけ */
export const searchTags = async (
  q?: string,
  limit = 12,
): Promise<TagCount[]> => {
  const response = await apiClient.get<TagCount[]>("/search/tags", {
    params: { q: q || undefined, limit },
  });
  return response.data;
};

/** ユーザー検索（ユーザー名・表示名）。完全一致 → 前方一致 → その他 の順 */
export const searchUsers = async ({
  q,
  match = "partial",
  limit = SEARCH_PAGE_SIZE,
  offset = 0,
}: {
  q: string;
  match?: SearchMatch;
  limit?: number;
  offset?: number;
}): Promise<PublicUser[]> => {
  const response = await apiClient.get<PublicUser[]>("/search/users", {
    params: { q, match, limit, offset },
  });
  return response.data;
};
