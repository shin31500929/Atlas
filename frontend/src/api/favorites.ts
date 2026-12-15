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
  const fetchPage = async () => {
    const response = await apiClient.get<FavoritePost[]>("/favorites", {
      params: { limit, offset },
    });
    return response.data;
  };

  // 先頭ページだけキャッシュする（画面に戻ったときすぐ出せるように）
  return offset === 0
    ? fetchCached(cacheKeys.favoritesFirstPage(limit), fetchPage)
    : fetchPage();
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
