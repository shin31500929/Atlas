import { Platform } from 'react-native';
import { API_URL, apiClient } from './client';
import type { ProfileFeedItem } from './posts';
import { cacheKeys, updateCached } from '../state/queryCache';

export const getRecords = async () => {
  const response = await apiClient.get('/records');

  return response.data;
};

export const createRecord = async (
  title: string,
  startedAt: string,
) => {
  const response = await apiClient.post('/records', {
    title,
    startedAt,
  });

  return response.data;
};

/**
 * 記録を終了する。
 * endedAt を渡すとその時刻で終了扱いにする（オフライン中に終わった記録を後から送るとき用）。
 */
export const endRecord = async (id: string, endedAt?: string) => {
  const response = await apiClient.patch(
    `/records/${id}`,
    endedAt ? { endedAt } : undefined,
  );

  return response.data;
};

export const updateRecordDetails = async (
  id: string,
  data: {
    story?: string | null;
    tags?: string[];
  },
) => {
  const response = await apiClient.patch(`/records/${id}/details`, data);

  return response.data;
};

//GPS送信用関数↓

export const addRecordLocation = async (
  recordId: string,
  latitude: number,
  longitude: number,
  recordedAt: string,
) => {
  const response = await apiClient.post(
    `/records/${recordId}/locations`,
    {
      latitude,
      longitude,
      recordedAt,
    },
  );

  return response.data;
};

/** 座標1点ぶん（一括送信用） */
export type RecordLocationInput = {
  latitude: number;
  longitude: number;
  /** ISO 8601 */
  recordedAt: string;
};

/**
 * 座標をまとめて送る（POST /records/:id/locations/bulk）。
 * 端末にためておいた GPS ログを、ネットにつながったときに一括で送るのに使う。
 * 同じ座標を再送してもサーバー側で二重には入らない。
 */
export const addRecordLocations = async (
  recordId: string,
  locations: RecordLocationInput[],
): Promise<{ inserted: number }> => {
  const response = await apiClient.post<{ inserted: number }>(
    `/records/${recordId}/locations/bulk`,
    { locations },
  );

  return response.data;
};

// 一覧表示用（バックエンドから記録を取ってくる）↓

/** GET /records が返す1件ぶんの形 */
export type ServerRecord = {
  id: string;
  title: string;
  startedAt: string;
  endedAt: string | null;
  createdAt: string;
  story: string | null;
  tags: string[];
};

/** GET /records/:id/locations が返す1点ぶんの形 */
export type ServerLocation = {
  id: string;
  recordId: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
};

/**
 * GET /records/:id 記録を1件取る。
 * 自分の記録か、タイムラインに投稿された記録だけ取れる（それ以外は 404）。
 */
export const getRecord = async (id: string): Promise<ServerRecord> => {
  const response = await apiClient.get<ServerRecord>(`/records/${id}`);
  return response.data;
};

export const getRecordLocations = async (
  recordId: string,
): Promise<ServerLocation[]> => {
  const response = await apiClient.get<ServerLocation[]>(
    `/records/${recordId}/locations`,
  );

  return response.data;
};

// 記録中の投稿（写真・動画・コメント）用 ↓

/** GET /records/:id/moments が返す1件（backend/src/records/moments.service.ts と対応） */
export type RecordMoment = {
  id: string;
  recordId: string;
  clientId: string | null;
  comment: string;
  /** /moments/<ファイル名>。コメントだけなら null */
  mediaPath: string | null;
  mediaType: "image" | "video" | null;
  latitude: number | null;
  longitude: number | null;
  /** ISO 8601 */
  recordedAt: string;
  /** 自分の記録の投稿か（GET /records/:id/moments だけ入る） */
  isMine?: boolean;
};

export type RecordMomentInput = {
  clientId: string;
  comment: string;
  mediaUri: string | null;
  mediaType: "image" | "video" | null;
  mimeType: string | null;
  fileName: string | null;
  latitude: number | null;
  longitude: number | null;
  recordedAt: string;
};

/** 動画は大きいので、ふだんのタイムアウト（10秒）より長く待つ */
const MOMENT_UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * 記録中の投稿を1件送る（POST /records/:id/moments, multipart）。
 * 同じ clientId を再送してもサーバー側で二重には入らない。
 */
export const addRecordMoment = async (
  recordId: string,
  moment: RecordMomentInput,
): Promise<RecordMoment> => {
  const formData = new FormData();
  formData.append("clientId", moment.clientId);
  formData.append("comment", moment.comment);
  formData.append("recordedAt", moment.recordedAt);
  if (moment.latitude != null && moment.longitude != null) {
    formData.append("latitude", String(moment.latitude));
    formData.append("longitude", String(moment.longitude));
  }

  if (moment.mediaUri && moment.mediaType) {
    const type =
      moment.mimeType ??
      (moment.mediaType === "video" ? "video/quicktime" : "image/jpeg");
    const name =
      moment.fileName ??
      moment.mediaUri.split("/").pop() ??
      (moment.mediaType === "video" ? "video.mov" : "image.jpg");

    if (Platform.OS === "web") {
      const blob = await (await fetch(moment.mediaUri)).blob();
      formData.append("media", blob, name);
    } else {
      // React Native の FormData はファイルを { uri, name, type } で受け取る
      formData.append("media", {
        uri: moment.mediaUri,
        name,
        type,
      } as unknown as Blob);
    }
  }

  const response = await apiClient.post<RecordMoment>(
    `/records/${encodeURIComponent(recordId)}/moments`,
    formData,
    { timeout: MOMENT_UPLOAD_TIMEOUT_MS },
  );
  return response.data;
};

/** 記録中の投稿を古い順に取る */
export const getRecordMoments = async (
  recordId: string,
): Promise<RecordMoment[]> => {
  const response = await apiClient.get<RecordMoment[]>(
    `/records/${encodeURIComponent(recordId)}/moments`,
  );
  return response.data;
};

/** サーバーに置いた写真・動画の URL */
/** 自分の記録の投稿を1件削除する（DELETE /records/:id/moments/:momentId） */
export const deleteRecordMoment = async (
  recordId: string,
  momentId: string,
): Promise<void> => {
  await apiClient.delete(
    `/records/${encodeURIComponent(recordId)}/moments/${encodeURIComponent(momentId)}`,
  );
  // プロフィールの「投稿」タブにも出ているので消しておく
  updateCached<ProfileFeedItem[]>(cacheKeys.profileFeed, (list) =>
    list.filter(
      (item) => item.type !== "moment" || item.moment.id !== momentId,
    ),
  );
};

export const momentMediaUrl = (mediaPath: string) => `${API_URL}${mediaPath}`;
