import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "../api/client";
import { deletePost, likePost, unlikePost, type Post } from "../api/posts";
import {
  SEARCH_PAGE_SIZE,
  searchPosts,
  type SearchMatch,
  type SearchScope,
} from "../api/search";
import { syncFavoritesFor } from "../state/favorites";

/** 入力が止まってから検索するまでの時間 */
export const SEARCH_DEBOUNCE_MS = 350;

/**
 * 検索語から投稿を探すフック（Search画面用）。
 *
 * - query が変わると、入力が止まってから自動で検索する（毎キー入力では投げない）
 * - 空の検索語のときは結果を空にする
 * - loadMore() で次のページを読む
 * - 古いリクエストの結果は捨てる（速く打ったときに結果が入れ替わらないように）
 */
export function useSearchPosts(
  query: string,
  match: SearchMatch = "partial",
  scope: SearchScope = "all",
) {
  const [results, setResults] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 今の結果がどの検索語のものか（「〇〇の検索結果」表示用） */
  const [searchedQuery, setSearchedQuery] = useState("");

  const generation = useRef(0);
  const offsetRef = useRef(0);
  const busyRef = useRef(false);

  const trimmed = query.trim();

  const run = useCallback(
    async (q: string) => {
      const current = ++generation.current;

      if (!q || q.replace(/^#+/, "").trim() === "") {
        busyRef.current = false;
        setResults([]);
        setHasMore(false);
        setError(null);
        setLoading(false);
        setSearchedQuery("");
        return;
      }

      busyRef.current = true;
      setLoading(true);
      setError(null);

      try {
        const page = await searchPosts({
          q,
          match,
          scope,
          limit: SEARCH_PAGE_SIZE,
          offset: 0,
        });
        if (current !== generation.current) return;
        setResults(page);
        void syncFavoritesFor(page.map((post) => post.id));
        offsetRef.current = page.length;
        setHasMore(page.length === SEARCH_PAGE_SIZE);
        setSearchedQuery(q);
      } catch (e) {
        if (current !== generation.current) return;
        setError(getErrorMessage(e));
      } finally {
        if (current === generation.current) {
          busyRef.current = false;
          setLoading(false);
        }
      }
    },
    [match, scope],
  );

  // 入力が止まったら検索する
  useEffect(() => {
    const timer = setTimeout(() => void run(trimmed), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [run, trimmed]);

  /** 待たずにすぐ検索する（キーボードの検索ボタン・再試行用） */
  const searchNow = useCallback(() => run(trimmed), [run, trimmed]);

  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore || error || !searchedQuery) return;

    const current = generation.current;
    busyRef.current = true;
    setLoadingMore(true);

    try {
      const page = await searchPosts({
        q: searchedQuery,
        match,
        scope,
        limit: SEARCH_PAGE_SIZE,
        offset: offsetRef.current,
      });
      if (current !== generation.current) return;
      setResults((prev) => {
        const seen = new Set(prev.map((post) => post.id));
        return [...prev, ...page.filter((post) => !seen.has(post.id))];
      });
      void syncFavoritesFor(page.map((post) => post.id));
      offsetRef.current += page.length;
      setHasMore(page.length === SEARCH_PAGE_SIZE);
    } catch (e) {
      if (current !== generation.current) return;
      setError(getErrorMessage(e));
    } finally {
      if (current === generation.current) {
        busyRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [error, hasMore, match, scope, searchedQuery]);

  /** 詳細画面などで変わった投稿を結果に反映する */
  const replacePost = useCallback((post: Post) => {
    setResults((prev) => prev.map((p) => (p.id === post.id ? post : p)));
  }, []);

  const toggleLike = useCallback(
    async (id: string) => {
      const target = results.find((post) => post.id === id);
      if (!target) return;

      replacePost({
        ...target,
        liked: !target.liked,
        likeCount: Math.max(0, target.likeCount + (target.liked ? -1 : 1)),
      });

      try {
        replacePost(
          target.liked ? await unlikePost(id) : await likePost(id),
        );
      } catch {
        replacePost(target);
      }
    },
    [replacePost, results],
  );

  /** 自分の投稿を削除して結果からも消す（失敗したら throw） */
  const removePost = useCallback(async (id: string) => {
    await deletePost(id);
    setResults((prev) => prev.filter((post) => post.id !== id));
    offsetRef.current = Math.max(0, offsetRef.current - 1);
  }, []);

  return {
    results,
    loading,
    loadingMore,
    hasMore,
    error,
    searchedQuery,
    searchNow,
    loadMore,
    toggleLike,
    removePost,
  };
}
