import { apiClient } from './client';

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
