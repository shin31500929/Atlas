import { useEffect, useRef, useState } from "react";
import type { PublicUser } from "../api/auth";
import { getErrorMessage } from "../api/client";
import { searchUsers, type SearchMatch } from "../api/search";
import { SEARCH_DEBOUNCE_MS } from "./useSearchPosts";

/**
 * ユーザー検索のフック（Search画面の「ユーザー検索」用）。
 * enabled のときだけ、入力が止まってからユーザーを探す。
 */
export function useSearchUsers(
  query: string,
  match: SearchMatch,
  enabled: boolean,
) {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchedQuery, setSearchedQuery] = useState("");
  const generation = useRef(0);

  const q = enabled ? query.trim().replace(/^@+/, "") : "";

  useEffect(() => {
    const current = ++generation.current;

    if (!q) {
      setUsers([]);
      setError(null);
      setLoading(false);
      setSearchedQuery("");
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const list = await searchUsers({ q, match });
        if (current !== generation.current) return;
        setUsers(list);
        setSearchedQuery(q);
      } catch (e) {
        if (current !== generation.current) return;
        setError(getErrorMessage(e));
      } finally {
        if (current === generation.current) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [match, q]);

  return { users, loading, error, searchedQuery };
}
