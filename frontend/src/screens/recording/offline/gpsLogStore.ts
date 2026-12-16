import AsyncStorage from "@react-native-async-storage/async-storage";
import type { PostTrip } from "../../../api/posts";
import type { GeoPoint } from "../types";

/**
 * 端末側の GPS ログ置き場。
 *
 * 記録中の座標はまずここに書き、そこからサーバー（本ログ）へ送る。
 * ネットにつながっていればすぐ送られて消え、つながっていなければたまっていく。
 * つながったら gpsLogSync がたまった分をまとめてサーバーの記録に書き足す。
 *
 * 保存先（AsyncStorage）:
 *   @atlas/gps-logs              … ログの一覧（GpsLog[]、座標は含まない）
 *   @atlas/gps-logs/<id>/points  … まだサーバーに送っていない座標（GeoPoint[]）
 *   @atlas/gps-logs/<id>/moments … まだサーバーに送っていない記録中の投稿（PendingMoment[]）
 */

export type PendingTripPost = {
  content: string;
  trip: Omit<PostTrip, "recordId">;
};

export type GpsLog = {
  /** 端末で振った ID（"local-..."） */
  localId: string;
  /** サーバーの記録 ID。まだ作れていなければ null */
  serverId: string | null;
  title: string;
  /** ISO 8601 */
  startedAt: string;
  /** 記録を終えた時刻。記録中は null */
  endedAt: string | null;
  /** 終了時刻をサーバーに送れたか */
  endSynced: boolean;
  /** 確認画面で「確定」したか。確定するまでは端末のログを消さない */
  confirmed: boolean;
  /** 確認画面で入れたストーリー・タグ */
  details: { story: string | null; tags: string[] } | null;
  detailsSynced: boolean;
  /** オフライン中に「タイムラインに投稿」を選んだときの投稿内容 */
  pendingPost: PendingTripPost | null;
  /** サーバーに送り終えた座標の数（表示用） */
  uploadedCount: number;
  /** 最後に記録した座標の時刻（ISO 8601）。途中で閉じられた記録の終了時刻に使う */
  lastPointAt: string | null;
};

const INDEX_KEY = "@atlas/gps-logs";
const pointsKey = (localId: string) => `${INDEX_KEY}/${localId}/points`;
const momentsKey = (localId: string) => `${INDEX_KEY}/${localId}/moments`;

/**
 * 記録中の投稿（写真・動画・コメント）で、まだサーバーに送っていないもの。
 * 写真・動画は端末のアプリ用フォルダにコピーしてある（momentMedia.ts）。
 */
export type PendingMoment = {
  /** 端末で振った ID。サーバーはこれで再送の重複をはじく */
  clientId: string;
  comment: string;
  /** 端末にコピーした写真・動画の URI。コメントだけなら null */
  mediaUri: string | null;
  mediaType: "image" | "video" | null;
  mimeType: string | null;
  fileName: string | null;
  latitude: number | null;
  longitude: number | null;
  /** 投稿した時刻（ISO 8601） */
  recordedAt: string;
};

// AsyncStorage の読み書きが await をまたいで混ざらないよう、1本の列に並べる
let queue: Promise<unknown> = Promise.resolve();
function withLock<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

// いま記録画面で記録中のログ（アプリを再起動すると空になる）
const activeLogIds = new Set<string>();

/** 記録画面が開いている間は true にしておく */
export function setGpsLogActive(localId: string, active: boolean) {
  if (active) {
    activeLogIds.add(localId);
  } else {
    activeLogIds.delete(localId);
  }
}

export function isGpsLogActive(localId: string): boolean {
  return activeLogIds.has(localId);
}

type Listener = () => void;
const listeners = new Set<Listener>();

/** ログが変わったら呼ばれる（未送信件数の表示更新用） */
export function subscribeGpsLogs(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.warn("[gpsLogStore] listener error", error);
    }
  });
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function readIndex(): Promise<GpsLog[]> {
  const logs = await readJson<GpsLog[]>(INDEX_KEY, []);
  return Array.isArray(logs) ? logs : [];
}

async function readPoints(localId: string): Promise<GeoPoint[]> {
  const points = await readJson<GeoPoint[]>(pointsKey(localId), []);
  return Array.isArray(points) ? points : [];
}

async function readMoments(localId: string): Promise<PendingMoment[]> {
  const moments = await readJson<PendingMoment[]>(momentsKey(localId), []);
  return Array.isArray(moments) ? moments : [];
}

async function updateLog(
  localId: string,
  updater: (log: GpsLog) => GpsLog,
): Promise<GpsLog | null> {
  const logs = await readIndex();
  const index = logs.findIndex((log) => log.localId === localId);
  if (index < 0) {
    return null;
  }
  logs[index] = updater(logs[index]);
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(logs));
  return logs[index];
}

export function isLocalId(id: string | null | undefined): boolean {
  return typeof id === "string" && id.startsWith("local-");
}

/**
 * 記録開始時に呼ぶ。ネットが無くても必ず成功する。
 * 作ったログは「記録中」になる（終わったら setGpsLogActive(id, false)）。
 */
export function createGpsLog(title: string, startedAt: string): Promise<GpsLog> {
  return withLock(async () => {
    const log: GpsLog = {
      localId: `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      serverId: null,
      title,
      startedAt,
      endedAt: null,
      endSynced: false,
      confirmed: false,
      details: null,
      detailsSynced: false,
      pendingPost: null,
      uploadedCount: 0,
      lastPointAt: null,
    };
    activeLogIds.add(log.localId);
    const logs = await readIndex();
    logs.push(log);
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(logs));
    notify();
    return log;
  });
}

export function listGpsLogs(): Promise<GpsLog[]> {
  return withLock(readIndex);
}

export function getGpsLog(localId: string): Promise<GpsLog | null> {
  return withLock(async () => {
    const logs = await readIndex();
    return logs.find((log) => log.localId === localId) ?? null;
  });
}

/** 座標を書き足す */
export function appendGpsPoints(
  localId: string,
  points: GeoPoint[],
): Promise<void> {
  if (points.length === 0) {
    return Promise.resolve();
  }
  return withLock(async () => {
    const current = await readPoints(localId);
    await AsyncStorage.setItem(
      pointsKey(localId),
      JSON.stringify([...current, ...points]),
    );
    const last = points[points.length - 1];
    await updateLog(localId, (log) => ({
      ...log,
      lastPointAt: new Date(last.timestamp).toISOString(),
    }));
    notify();
  });
}

/** まだサーバーに送っていない座標（古い順） */
export function getUnsentPoints(localId: string): Promise<GeoPoint[]> {
  return withLock(() => readPoints(localId));
}

/**
 * サーバーに送れた座標を消す。
 * 送っている間に新しい座標が足されていることがあるので、先頭から count 個だけ消す。
 */
export function markPointsUploaded(
  localId: string,
  count: number,
): Promise<void> {
  return withLock(async () => {
    const current = await readPoints(localId);
    const rest = current.slice(count);
    if (rest.length > 0) {
      await AsyncStorage.setItem(pointsKey(localId), JSON.stringify(rest));
    } else {
      await AsyncStorage.removeItem(pointsKey(localId));
    }
    await updateLog(localId, (log) => ({
      ...log,
      uploadedCount: log.uploadedCount + Math.min(count, current.length),
    }));
    notify();
  });
}

export function setGpsLogServerId(
  localId: string,
  serverId: string,
): Promise<GpsLog | null> {
  return withLock(async () => {
    const log = await updateLog(localId, (current) => ({
      ...current,
      serverId,
    }));
    notify();
    return log;
  });
}

/** 記録を終えたとき */
export function finishGpsLog(
  localId: string,
  endedAt: string,
): Promise<GpsLog | null> {
  return withLock(async () => {
    const log = await updateLog(localId, (current) => ({
      ...current,
      endedAt,
      endSynced: false,
    }));
    notify();
    return log;
  });
}

export function markGpsLogEndSynced(localId: string): Promise<void> {
  return withLock(async () => {
    await updateLog(localId, (log) => ({ ...log, endSynced: true }));
    notify();
  });
}

/**
 * 確認画面で「確定」したときに呼ぶ。
 * ストーリー・タグを持たせて（あとでサーバーに送る）、確定済みにする。
 * ログがもう無ければ null。
 */
export function confirmGpsLog(
  localId: string,
  details: { story: string | null; tags: string[] },
  pendingPost: PendingTripPost | null,
): Promise<GpsLog | null> {
  return withLock(async () => {
    const log = await updateLog(localId, (current) => ({
      ...current,
      confirmed: true,
      details,
      detailsSynced: false,
      pendingPost,
    }));
    notify();
    return log;
  });
}

export function markGpsLogDetailsSynced(localId: string): Promise<void> {
  return withLock(async () => {
    await updateLog(localId, (log) => ({ ...log, detailsSynced: true }));
    notify();
  });
}

/** タイムラインへの投稿を予約する（記録がサーバーに届いたら投稿する） */
export function setGpsLogPendingPost(
  localId: string,
  post: PendingTripPost | null,
): Promise<void> {
  return withLock(async () => {
    await updateLog(localId, (log) => ({ ...log, pendingPost: post }));
    notify();
  });
}

/** 全部サーバーに送り終えたログを消す */
export function removeGpsLog(localId: string): Promise<void> {
  return withLock(async () => {
    const logs = await readIndex();
    await AsyncStorage.setItem(
      INDEX_KEY,
      JSON.stringify(logs.filter((log) => log.localId !== localId)),
    );
    await AsyncStorage.removeItem(pointsKey(localId));
    await AsyncStorage.removeItem(momentsKey(localId));
    notify();
  });
}

/** 記録中の投稿を端末にためる（ネットが無くても必ず成功する） */
export function addPendingMoment(
  localId: string,
  moment: PendingMoment,
): Promise<void> {
  return withLock(async () => {
    const current = await readMoments(localId);
    await AsyncStorage.setItem(
      momentsKey(localId),
      JSON.stringify([...current, moment]),
    );
    notify();
  });
}

/** まだサーバーに送っていない記録中の投稿（古い順） */
export function getUnsentMoments(localId: string): Promise<PendingMoment[]> {
  return withLock(() => readMoments(localId));
}

/** サーバーに送れた（またはあきらめた）投稿を端末から消す */
export function removePendingMoment(
  localId: string,
  clientId: string,
): Promise<void> {
  return withLock(async () => {
    const rest = (await readMoments(localId)).filter(
      (moment) => moment.clientId !== clientId,
    );
    if (rest.length > 0) {
      await AsyncStorage.setItem(momentsKey(localId), JSON.stringify(rest));
    } else {
      await AsyncStorage.removeItem(momentsKey(localId));
    }
    notify();
  });
}

/**
 * 記録 ID（端末の ID でもサーバーの ID でもよい）から、まだ送っていない投稿を探す。
 * 記録の詳細画面で、サーバーの分と合わせて表示するのに使う。
 */
export function findUnsentMomentsForRecord(
  recordId: string,
): Promise<PendingMoment[]> {
  return withLock(async () => {
    const logs = await readIndex();
    const log = logs.find(
      (item) => item.localId === recordId || item.serverId === recordId,
    );
    return log ? readMoments(log.localId) : [];
  });
}

/**
 * まだ送っていない投稿を、送らずに消す（ユーザーが削除したとき）。
 * 記録 ID は端末の ID でもサーバーの ID でもよい。消した投稿を返す（写真・動画の後片付け用）。
 */
export async function discardUnsentMoment(
  recordId: string,
  clientId: string,
): Promise<PendingMoment | null> {
  const log = (await withLock(readIndex)).find(
    (item) => item.localId === recordId || item.serverId === recordId,
  );
  if (!log) {
    return null;
  }
  const target =
    (await getUnsentMoments(log.localId)).find(
      (moment) => moment.clientId === clientId,
    ) ?? null;
  if (target) {
    await removePendingMoment(log.localId, clientId);
  }
  return target;
}

export type GpsLogSummary = {
  /** サーバーに送り切れていないログの数 */
  pendingLogs: number;
  /** まだ送っていない座標の数 */
  pendingPoints: number;
};

export function getGpsLogSummary(): Promise<GpsLogSummary> {
  return withLock(async () => {
    const logs = await readIndex();
    let pendingPoints = 0;
    for (const log of logs) {
      pendingPoints += (await readPoints(log.localId)).length;
    }
    return { pendingLogs: logs.length, pendingPoints };
  });
}

/** 1つのログについて、まだ送っていない座標の数 */
export async function countUnsentPoints(localId: string): Promise<number> {
  return (await getUnsentPoints(localId)).length;
}
