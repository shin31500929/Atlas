import { useCallback, useRef, useState } from "react";
import { getErrorMessage } from "../api/client";
import {
  getPosts,
  likePost,
  POSTS_PAGE_SIZE,
  unlikePost,
  type Post,
} from "../api/posts";

type Options = {
  /** true でいいね済みの投稿だけ */
  liked?: boolean;
  /** true でログイン中のユーザーの投稿だけ */
  mine?: boolean;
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
 */
export function usePostList({
  liked,
  mine,
  pageSize = POSTS_PAGE_SIZE,
}: Options = {}) {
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
      busyRef.current = true;
      if (pullToRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const page = await getPosts({ limit: pageSize, offset: 0, liked, mine });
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
    [liked, mine, pageSize],
  );

  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore || error) return;

    const current = generation.current;
    busyRef.current = true;
    setLoadingMore(true);

    try {
      const page = await getPosts({
        limit: pageSize,
        offset: offsetRef.current,
        liked,
        mine,
      });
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
  }, [error, hasMore, liked, mine, pageSize]);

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
      } catch {
        // 失敗したら元に戻す（エラー内容は apiClient が開発時にログへ出す）
        apply(target);
      }
    },
    [posts],
  );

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
  };
}
