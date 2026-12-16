/**
 * サーバーから取ったデータの一時置き場（issue #33）。
 *
 * テーマやログイン状態のような「アプリの状態」とは分けて、
 * 投稿一覧・お気に入りなどの「サーバーのデータ」だけをここに置く。
 *
 * - 一度取ったデータを key ごとに覚えておき、画面に戻ったときはまずそれを見せる
 * - staleTime を過ぎていなければ API を呼び直さない
 * - 同じ key の取得が重なったら、1回の通信を共有する
 * - データを変えたら invalidate で古いキャッシュを捨てる
 *
 * メモリ上だけに持つので、アプリを再起動すると空になる。
 */

type Entry<T> = {
  data: T;
  updatedAt: number;
};

type Listener = () => void;

/** これより新しいデータは、画面に戻ってきても取り直さない */
export const DEFAULT_STALE_TIME_MS = 30_000;

const entries = new Map<string, Entry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<Listener>>();

const notify = (key: string) => {
  listeners.get(key)?.forEach((listener) => listener());
};

/** キャッシュにあるデータ（無ければ undefined） */
export function getCached<T>(key: string): Entry<T> | undefined {
  return entries.get(key) as Entry<T> | undefined;
}

export function setCached<T>(key: string, data: T) {
  entries.set(key, { data, updatedAt: Date.now() });
  notify(key);
}

/** まだ新しいデータか */
export function isFresh(key: string, staleTime = DEFAULT_STALE_TIME_MS) {
  const entry = entries.get(key);
  return entry !== undefined && Date.now() - entry.updatedAt < staleTime;
}

/**
 * key に対応するデータを返す。
 * 新しいキャッシュがあればそれを、無ければ fetcher で取ってキャッシュする。
 * force: true ならキャッシュを無視して取り直す（引っ張って更新など）。
 */
export async function fetchCached<T>(
  key: string,
  fetcher: () => Promise<T>,
  { staleTime = DEFAULT_STALE_TIME_MS, force = false } = {},
): Promise<T> {
  if (!force && isFresh(key, staleTime)) {
    return (entries.get(key) as Entry<T>).data;
  }

  const running = inFlight.get(key);
  if (running) return running as Promise<T>;

  const request = fetcher()
    .then((data) => {
      setCached(key, data);
      return data;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}

/**
 * prefix で始まる key のキャッシュをまとめて書き換える。
 * いいねなど、一覧の中の1件だけ変わったときに使う（取り直さずに済む）。
 */
export function updateCached<T>(prefix: string, updater: (data: T) => T) {
  for (const [key, entry] of entries) {
    if (!key.startsWith(prefix)) continue;
    entries.set(key, { ...entry, data: updater(entry.data as T) });
    notify(key);
  }
}

/**
 * prefix で始まる key のキャッシュを捨てる（次に使うとき取り直される）。
 * 引数なしなら全部捨てる（ログアウト時など）。
 */
export function invalidateCached(prefix = "") {
  for (const key of [...entries.keys()]) {
    if (key.startsWith(prefix)) {
      entries.delete(key);
      notify(key);
    }
  }
}

/** key のキャッシュが変わったら呼ばれる。戻り値で解除 */
export function subscribeCached(key: string, listener: Listener) {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(key);
  };
}

/** キャッシュの key（ここに集めておくと invalidate の漏れが減る） */
export const cacheKeys = {
  /** 投稿一覧（全部） */
  posts: "posts:",
  /** 投稿一覧の先頭ページ（絞り込み条件ごと） */
  postsFirstPage: (params: { liked?: boolean; mine?: boolean; limit: number }) =>
    `posts:first:liked=${params.liked ?? "all"}:mine=${params.mine ? 1 : 0}:limit=${params.limit}`,
  /** プロフィールの「投稿」タブ（自分の投稿＋記録中の投稿）の先頭ページ */
  profileFeed: "profileFeed:",
  profileFeedFirstPage: (limit: number) => `profileFeed:first:limit=${limit}`,
  /** お気に入り（全部） */
  favorites: "favorites:",
  favoritesFirstPage: (limit: number) => `favorites:first:limit=${limit}`,
  /** 🔖が付いている投稿の id（お気に入りの変更で消されないよう favorites: とは別にする） */
  favoriteIds: "favoriteIds",
  favoriteStatus: (postId: string) => `favorites:status:${postId}`,
} as const;
