import { useCallback, useRef, useState } from "react";
import { getErrorMessage } from "../api/client";
import {
  deletePost,
  getPosts,
  likePost,
  POSTS_PAGE_SIZE,
  unlikePost,
  type Post,
} from "../api/posts";
import { getFavorites } from "../api/favorites";
import { mergeFavoriteIds, syncFavoritesFor } from "../state/favorites";
import {
  cacheKeys,
  getCached,
  invalidateCached,
  isFresh,
  setCached,
  updateCached,
} from "../state/queryCache";

type Options = {
  /** true でいいね済みの投稿だけ */
  liked?: boolean;
  /** true でログイン中のユーザーの投稿だけ */
  mine?: boolean;
  /** true で自分のお気に入り（🔖 保存済み）の投稿だけ。liked より優先 */
  favorites?: boolean;
  pageSize?: number;
};

/**
 * 投稿一覧をページごとに読み込むフック（タイムライン・プロフィールで共通）。
 *
 * 自動では読み込まないので、画面側で useFocusEffect などから reload() を呼ぶ。
 * （reload は絞り込み条件が変わると作り直されるので、依存配列に入れておけば
 *   条件の切り替え時にも読み直される）
 *
 * - reload(): 先頭から読み直す（画面に戻ってきたとき・引っ張って更新）
 * - loadMore(): 次のページを読む（FlatList の onEndReached で呼ぶ）
 * - toggleLike(): いいねを切り替えてサーバーにも保存する
 *
 * 先頭ページはキャッシュ（src/state/queryCache.ts）に置くので、
 * 画面に戻ってきたときは前回の一覧をすぐ出し、古くなっていれば裏で取り直す。
 * 引っ張って更新したときは必ず取り直す。
 */
export function usePostList({
  liked,
  mine,
  favorites = false,
  pageSize = POSTS_PAGE_SIZE,
}: Options = {}) {
  /** 1ページ取って、🔖の状態も合わせておく */
  const fetchPage = useCallback(
    async (offset: number): Promise<Post[]> => {
      if (favorites) {
        const page = await getFavorites({ limit: pageSize, offset });
        // 保存済みの一覧に出ているものは全部🔖あり
        mergeFavoriteIds(
          page.map((post) => post.id),
          page.map((post) => post.id),
        );
        return page;
      }
      const page = await getPosts({ limit: pageSize, offset, liked, mine });
      void syncFavoritesFor(page.map((post) => post.id));
      return page;
    },
    [favorites, liked, mine, pageSize],
  );

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 古いリクエストの結果で上書きしないための世代番号
  const generation = useRef(0);
  const offsetRef = useRef(0);
  const busyRef = useRef(false);

  const reload = useCallback(
    async ({ pullToRefresh = false }: { pullToRefresh?: boolean } = {}) => {
      const current = ++generation.current;
      const cacheKey = favorites
        ? cacheKeys.favoritesFirstPage(pageSize)
        : cacheKeys.postsFirstPage({ liked, mine, limit: pageSize });
      const cached = getCached<Post[]>(cacheKey);

      if (!pullToRefresh && cached) {
        // 前回の一覧をすぐ見せる
        setPosts(cached.data);
        offsetRef.current = cached.data.length;
        setHasMore(cached.data.length === pageSize);
        setLoading(false);
        setError(null);
        // まだ新しければ通信しない
        if (isFresh(cacheKey)) {
          busyRef.current = false;
          return;
        }
      }

      busyRef.current = true;
      if (pullToRefresh) {
        setRefreshing(true);
      } else if (!cached) {
        setLoading(true);
      }
      setError(null);

      try {
        const page = await fetchPage(0);
        setCached(cacheKey, page);
        if (current !== generation.current) return;
        setPosts(page);
        offsetRef.current = page.length;
        setHasMore(page.length === pageSize);
      } catch (e) {
        if (current !== generation.current) return;
        setError(getErrorMessage(e));
      } finally {
        if (current === generation.current) {
          busyRef.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [favorites, fetchPage, liked, mine, pageSize],
  );

  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore || error) return;

    const current = generation.current;
    busyRef.current = true;
    setLoadingMore(true);

    try {
      const page = await fetchPage(offsetRef.current);
      if (current !== generation.current) return;
      // 読み込みの間に投稿が増えると同じ投稿が混ざることがあるので id で除く
      setPosts((prev) => {
        const seen = new Set(prev.map((post) => post.id));
        return [...prev, ...page.filter((post) => !seen.has(post.id))];
      });
      offsetRef.current += page.length;
      setHasMore(page.length === pageSize);
    } catch (e) {
      if (current !== generation.current) return;
      setError(getErrorMessage(e));
    } finally {
      if (current === generation.current) {
        busyRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [error, fetchPage, hasMore, pageSize]);

  const toggleLike = useCallback(
    async (id: string) => {
      const target = posts.find((post) => post.id === id);
      if (!target) return;

      const apply = (post: Post) =>
        setPosts((prev) => prev.map((p) => (p.id === post.id ? post : p)));

      // 先に画面を変えてから、サーバーの結果で置き換える
      apply({
        ...target,
        liked: !target.liked,
        likeCount: Math.max(0, target.likeCount + (target.liked ? -1 : 1)),
      });

      try {
        const saved = target.liked ? await unlikePost(id) : await likePost(id);
        apply(saved);
        // キャッシュの一覧も同じ投稿を書き換える。
        // 「いいね済みだけ」の一覧は顔ぶれが変わるので捨てて取り直させる
        updateCached<Post[]>(cacheKeys.posts, (list) =>
          list.map((post) => (post.id === saved.id ? saved : post)),
        );
        invalidateCached(cacheKeys.favoritesFirstPage(pageSize));
        invalidateCached(cacheKeys.profileFeed);
        invalidateCached(
          cacheKeys.postsFirstPage({ liked: true, limit: pageSize }),
        );
      } catch {
        // 失敗したら元に戻す（エラー内容は apiClient が開発時にログへ出す）
        apply(target);
      }
    },
    [pageSize, posts],
  );

  /** 自分の投稿を削除して一覧からも消す（失敗したら throw） */
  const removePost = useCallback(async (id: string) => {
    await deletePost(id);
    setPosts((prev) => prev.filter((post) => post.id !== id));
    offsetRef.current = Math.max(0, offsetRef.current - 1);
  }, []);

  return {
    posts,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    error,
    reload,
    loadMore,
    toggleLike,
    removePost,
  };
}
