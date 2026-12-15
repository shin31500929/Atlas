import { useMemo, useSyncExternalStore } from "react";
import {
  addFavorite,
  getFavoritedPostIds,
  removeFavorite,
} from "../api/favorites";
import { cacheKeys, getCached, setCached, subscribeCached } from "./queryCache";

/**
 * どの投稿に🔖が付いているか（お気に入り済みか）を、画面をまたいで共有する。
 * タイムラインで付けた🔖がプロフィールの「保存済み」にもすぐ反映されるように、
 * キャッシュ（queryCache）に id の一覧として置いておく。
 */

const readIds = () => getCached<string[]>(cacheKeys.favoriteIds)?.data ?? [];

const writeIds = (ids: Set<string>) =>
  setCached(cacheKeys.favoriteIds, [...ids]);

/** checked の投稿について、favorited に入っているものだけ🔖ありにする */
export function mergeFavoriteIds(checked: string[], favorited: string[]) {
  const next = new Set(readIds());
  checked.forEach((id) => next.delete(id));
  favorited.forEach((id) => next.add(id));
  writeIds(next);
}

/** 一覧の投稿がお気に入り済みかをサーバーに聞いて反映する（失敗しても一覧は出す） */
export async function syncFavoritesFor(postIds: string[]) {
  try {
    mergeFavoriteIds(postIds, await getFavoritedPostIds(postIds));
  } catch {
    // 🔖が出ないだけなので何もしない
  }
}

const setFavorite = (postId: string, on: boolean) => {
  const next = new Set(readIds());
  if (on) next.add(postId);
  else next.delete(postId);
  writeIds(next);
};

/** 🔖を切り替えてサーバーにも保存する。失敗したら元に戻す */
export async function toggleFavorite(postId: string) {
  const was = readIds().includes(postId);
  setFavorite(postId, !was);
  try {
    const status = was
      ? await removeFavorite(postId)
      : await addFavorite(postId);
    setFavorite(postId, status.favorited);
  } catch {
    setFavorite(postId, was);
  }
}

const EMPTY: string[] = [];

/** お気に入り済みの投稿 id。🔖の表示に使う */
export function useFavoriteIds(): Set<string> {
  const ids = useSyncExternalStore(
    (listener) => subscribeCached(cacheKeys.favoriteIds, listener),
    () => getCached<string[]>(cacheKeys.favoriteIds)?.data ?? EMPTY,
    () => EMPTY,
  );
  return useMemo(() => new Set(ids), [ids]);
}
