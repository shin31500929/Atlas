import type { PublicUser } from "./auth";
import { apiClient } from "./client";
import type { RecordMoment } from "./records";
import {
  cacheKeys,
  invalidateCached,
  updateCached,
} from "../state/queryCache";

/** GET /posts が返す1件ぶんの形（backend/src/posts/posts.service.ts の Post と対応） */
export type Post = {
  id: string;
  content: string;
  imagePath: string | null;
  likeCount: number;
  liked: boolean;
  /** ISO 8601 */
  createdAt: string;
  /** 移動記録から投稿されたものだけ入る */
  trip: PostTrip | null;
  /** 投稿したユーザー。ログイン機能より前の投稿は null */
  author: PublicUser | null;
  /** ログイン中のユーザー自身の投稿か */
  isMine: boolean;
};

export type GetPostsParams = {
  /** 1回で取る件数（サーバー側で最大100） */
  limit?: number;
  /** 何件目から取るか */
  offset?: number;
  /** true でいいね済みの投稿だけ */
  liked?: boolean;
  /** true でログイン中のユーザーの投稿だけ（プロフィール） */
  mine?: boolean;
};

/** 1ページあたりの件数の既定値 */
export const POSTS_PAGE_SIZE = 20;

/**
 * 投稿一覧を新しい順に取る（issue #26）。
 * 全件は取らず、limit / offset でページごとに取る。
 */
export const getPosts = async ({
  limit = POSTS_PAGE_SIZE,
  offset = 0,
  liked,
  mine,
}: GetPostsParams = {}): Promise<Post[]> => {
  const response = await apiClient.get<Post[]>("/posts", {
    params: { limit, offset, liked, mine: mine || undefined },
  });

  return response.data;
};

/** 投稿に紐づく移動記録の情報（GET /posts/:id で返る） */
export type PostRecordSummary = {
  id: string;
  title: string;
  story: string | null;
  tags: string[];
  /** ISO 8601 */
  startedAt: string;
  endedAt: string | null;
};

/** GET /posts/:id が返す形。一覧の Post に移動記録の詳細を足したもの */
export type PostDetail = Post & {
  record: PostRecordSummary | null;
};

/** 投稿を1件、詳しく取る（issue #27） */
export const getPost = async (postId: string): Promise<PostDetail> => {
  const response = await apiClient.get<PostDetail>(
    `/posts/${encodeURIComponent(postId)}`,
  );
  return response.data;
};

export const createPost = async (
  content: string,
  imageUri: string | null,
) => {
  const formData = new FormData();

  formData.append("content", content);

  if (imageUri) {
    const response = await fetch(imageUri);
    const blob = await response.blob();

    const filename =
      imageUri.split("/").pop() ?? "image.jpg";

    formData.append(
      "image",
      new File([blob], filename, {
        type: blob.type || "image/jpeg",
      }),
    );
  }

  const response = await apiClient.post("/posts", formData);
  // 一覧のキャッシュは古くなったので、次に開いたとき取り直させる
  invalidateCached(cacheKeys.posts);
  invalidateCached(cacheKeys.profileFeed);

  return response.data;
};

/**
 * 自分の投稿を削除する（DELETE /posts/:id）。他人の投稿は 404 になる。
 * キャッシュに残った一覧からも消しておく。
 */
export const deletePost = async (postId: string): Promise<void> => {
  await apiClient.delete(`/posts/${encodeURIComponent(postId)}`);
  updateCached<Post[]>(cacheKeys.posts, (list) =>
    list.filter((post) => post.id !== postId),
  );
  updateCached<ProfileFeedItem[]>(cacheKeys.profileFeed, (list) =>
    list.filter((item) => item.type !== "post" || item.post.id !== postId),
  );
  invalidateCached(cacheKeys.favorites);
};

export const likePost = async (postId: string): Promise<Post> => {
  const response = await apiClient.post<Post>(`/posts/${postId}/likes`);
  return response.data;
};

export const unlikePost = async (postId: string): Promise<Post> => {
  const response = await apiClient.delete<Post>(`/posts/${postId}/likes`);
  return response.data;
};

// 移動記録からタイムラインに投稿する用 ↓

/** 投稿に紐づく移動記録のサマリ（backend/src/posts/posts.service.ts と対応） */
export type PostTrip = {
  recordId: string | null;
  distanceKm: number;
  maxSpeedKmh: number;
  elapsedMs: number;
  /** ISO 8601 */
  startedAt: string;
  tags: string[];
};

/**
 * 移動記録をタイムラインに投稿する。
 * 画像は付けないので FormData ではなく JSON で送る。
 */
export const createTripPost = async (content: string, trip: PostTrip) => {
  const response = await apiClient.post("/posts", { content, trip });
  invalidateCached(cacheKeys.posts);
  invalidateCached(cacheKeys.profileFeed);

  return response.data;
};

// プロフィールの「投稿」タブ用 ↓

/** 記録中の投稿（タイムラインには出ない）。backend の ProfileMoment と対応 */
export type ProfileMoment = RecordMoment & {
  /** どの移動記録の投稿か */
  recordTitle: string;
};

/** プロフィールの「投稿」タブの1件 */
export type ProfileFeedItem =
  | { type: "post"; post: Post }
  | { type: "moment"; moment: ProfileMoment };

/**
 * 自分の投稿を新しい順に取る（GET /posts/profile）。
 * タイムラインの投稿に加えて、記録中に残した写真・動画・コメントも入る。
 */
export const getProfileFeed = async ({
  limit = POSTS_PAGE_SIZE,
  offset = 0,
}: { limit?: number; offset?: number } = {}): Promise<ProfileFeedItem[]> => {
  const response = await apiClient.get<ProfileFeedItem[]>("/posts/profile", {
    params: { limit, offset },
  });
  return response.data;
};

/** 一覧の key（投稿と記録中の投稿は id が重なりうるので種類を付ける） */
export const profileFeedItemKey = (item: ProfileFeedItem) =>
  item.type === "post" ? `post-${item.post.id}` : `moment-${item.moment.id}`;
