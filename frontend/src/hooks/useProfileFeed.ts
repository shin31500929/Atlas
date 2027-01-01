import { useCallback, useRef, useState } from "react";
import { getErrorMessage } from "../api/client";
import { deleteRecordMoment } from "../api/records";
import {
  deletePost,
  getProfileFeed,
  likePost,
  POSTS_PAGE_SIZE,
  profileFeedItemKey,
  unlikePost,
  type Post,
  type ProfileFeedItem,
} from "../api/posts";
import { syncFavoritesFor } from "../state/favorites";
import {
  cacheKeys,
  getCached,
  invalidateCached,
  isFresh,
  setCached,
  updateCached,
} from "../state/queryCache";

const postIdsOf = (items: ProfileFeedItem[]) =>
  items.flatMap((item) => (item.type === "post" ? [item.post.id] : []));

/**
 * プロフィールの「投稿」タブの一覧（自分の投稿＋記録中の投稿）。
 * 使い方は usePostList と同じ（reload / loadMore / toggleLike）。
 */
export function useProfileFeed({
  pageSize = POSTS_PAGE_SIZE,
}: { pageSize?: number } = {}) {
  const [items, setItems] = useState<ProfileFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const generation = useRef(0);
  const offsetRef = useRef(0);
  const busyRef = useRef(false);

  const fetchPage = useCallback(
    async (offset: number) => {
      const page = await getProfileFeed({ limit: pageSize, offset });
      void syncFavoritesFor(postIdsOf(page));
      return page;
    },
    [pageSize],
  );

  const reload = useCallback(
    async ({ pullToRefresh = false }: { pullToRefresh?: boolean } = {}) => {
      const current = ++generation.current;
      const cacheKey = cacheKeys.profileFeedFirstPage(pageSize);
      const cached = getCached<ProfileFeedItem[]>(cacheKey);

      if (!pullToRefresh && cached) {
        setItems(cached.data);
        offsetRef.current = cached.data.length;
        setHasMore(cached.data.length === pageSize);
        setLoading(false);
        setError(null);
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
        setItems(page);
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
    [fetchPage, pageSize],
  );

  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore || error) return;

    const current = generation.current;
    busyRef.current = true;
    setLoadingMore(true);
    try {
      const page = await fetchPage(offsetRef.current);
      if (current !== generation.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map(profileFeedItemKey));
        return [
          ...prev,
          ...page.filter((item) => !seen.has(profileFeedItemKey(item))),
        ];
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
      const found = items.find(
        (item) => item.type === "post" && item.post.id === id,
      );
      if (!found || found.type !== "post") return;
      const target = found.post;

      const replace = (list: ProfileFeedItem[], post: Post) =>
        list.map((item) =>
          item.type === "post" && item.post.id === post.id
            ? { type: "post" as const, post }
            : item,
        );
      const apply = (post: Post) => setItems((prev) => replace(prev, post));

      apply({
        ...target,
        liked: !target.liked,
        likeCount: Math.max(0, target.likeCount + (target.liked ? -1 : 1)),
      });

      try {
        const saved = target.liked ? await unlikePost(id) : await likePost(id);
        apply(saved);
        updateCached<ProfileFeedItem[]>(cacheKeys.profileFeed, (list) =>
          replace(list, saved),
        );
        // タイムラインなど投稿一覧のキャッシュも同じ投稿を書き換える
        updateCached<Post[]>(cacheKeys.posts, (list) =>
          list.map((post) => (post.id === saved.id ? saved : post)),
        );
        invalidateCached(
          cacheKeys.postsFirstPage({ liked: true, limit: pageSize }),
        );
      } catch {
        apply(target);
      }
    },
    [items, pageSize],
  );

  /** 自分の投稿・記録中の投稿を削除して一覧からも消す（失敗したら throw） */
  const removeItem = useCallback(async (target: ProfileFeedItem) => {
    if (target.type === "post") {
      await deletePost(target.post.id);
    } else {
      await deleteRecordMoment(target.moment.recordId, target.moment.id);
    }
    const key = profileFeedItemKey(target);
    setItems((prev) => prev.filter((item) => profileFeedItemKey(item) !== key));
    offsetRef.current = Math.max(0, offsetRef.current - 1);
  }, []);

  return {
    items,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    error,
    reload,
    loadMore,
    toggleLike,
    removeItem,
  };
}
