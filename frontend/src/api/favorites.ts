import { apiClient } from "./client";
import type { Post } from "./posts";
import {
  cacheKeys,
  fetchCached,
  invalidateCached,
  setCached,
} from "../state/queryCache";

/** POST / DELETE /posts/:id/favorite が返す形（backend/src/favorites と対応） */
export type FavoriteStatus = {
  postId: string;
  favorited: boolean;
  favoriteCount: number;
};

/** GET /favorites の1件ぶん */
export type FavoritePost = Post & {
  /** ISO 8601 */
  favoritedAt: string;
};

export const FAVORITES_PAGE_SIZE = 20;

/** 自分のお気に入り一覧（お気に入りした新しい順） */
export const getFavorites = async ({
  limit = FAVORITES_PAGE_SIZE,
  offset = 0,
}: { limit?: number; offset?: number } = {}): Promise<FavoritePost[]> => {
  // キャッシュは一覧を使う側（usePostList）で持つ
  const response = await apiClient.get<FavoritePost[]>("/favorites", {
    params: { limit, offset },
  });
  return response.data;
};

/** 渡した投稿のうち、お気に入り済みのものの id（一覧の🔖表示用） */
export const getFavoritedPostIds = async (
  postIds: string[],
): Promise<string[]> => {
  if (postIds.length === 0) return [];
  const response = await apiClient.get<string[]>("/favorites/ids", {
    params: { postIds: postIds.join(",") },
  });
  return response.data;
};

/** 投稿をお気に入りしているか */
export const getFavoriteStatus = (postId: string) =>
  fetchCached(cacheKeys.favoriteStatus(postId), async () => {
    const response = await apiClient.get<FavoriteStatus>(
      `/posts/${postId}/favorite`,
    );
    return response.data;
  });

const saveStatus = (status: FavoriteStatus) => {
  // 一覧は中身が変わるので捨てて、この投稿の状態だけ最新にしておく
  invalidateCached(cacheKeys.favorites);
  setCached(cacheKeys.favoriteStatus(status.postId), status);
  return status;
};

/** お気に入り登録（何度呼んでも1件だけ） */
export const addFavorite = async (postId: string) => {
  const response = await apiClient.post<FavoriteStatus>(
    `/posts/${postId}/favorite`,
  );
  return saveStatus(response.data);
};

/** お気に入り解除 */
export const removeFavorite = async (postId: string) => {
  const response = await apiClient.delete<FavoriteStatus>(
    `/posts/${postId}/favorite`,
  );
  return saveStatus(response.data);
};
