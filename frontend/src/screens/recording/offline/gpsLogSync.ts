import { AppState, type AppStateStatus } from "react-native";
import * as Network from "expo-network";
import { ApiError } from "../../../api/client";
import { createTripPost } from "../../../api/posts";
import {
  addRecordLocations,
  addRecordMoment,
  createRecord,
  endRecord,
  updateRecordDetails,
} from "../../../api/records";
import { replaceTripId } from "../storage/tripStorage";
import { cacheKeys, invalidateCached } from "../../../state/queryCache";
import { deleteMomentMedia } from "./momentMedia";
import {
  finishGpsLog,
  getGpsLog,
  isGpsLogActive,
  getUnsentMoments,
  getUnsentPoints,
  listGpsLogs,
  markGpsLogDetailsSynced,
  markGpsLogEndSynced,
  markPointsUploaded,
  removeGpsLog,
  removePendingMoment,
  setGpsLogPendingPost,
  setGpsLogServerId,
  type GpsLog,
} from "./gpsLogStore";

/**
 * 端末にためた GPS ログを、サーバーの記録（本ログ）に書き足す。
 *
 * 1つのログについて、次の順に「まだ済んでいないところ」から進める:
 *   1. サーバーに記録を作る（オフラインで始めた記録はまだ無い）
 *   2. たまっている座標をまとめて送る
 *   2b. 記録中の投稿（写真・動画・コメント）を1件ずつ送る
 *   3. 終了時刻を送る
 *   4. ストーリー・タグを送る
 *   5. 予約されていたタイムライン投稿を出す
 * 途中で通信が切れたら、そこで止めて次の機会にやり直す。
 * 済んだところは端末側に印を付けているので、二重には送らない
 * （座標はサーバー側でも重複をはじいている）。
 */

/** 1回のリクエストで送る座標の数（サーバーの上限は 1000） */
const UPLOAD_BATCH_SIZE = 500;
/** ネットにつながっている間、未送信が残っていれば何秒おきに送り直すか */
const RETRY_INTERVAL_MS = 30_000;
/** 確認画面で確定されなかったログを端末に残しておく時間 */
const UNCONFIRMED_KEEP_MS = 24 * 60 * 60 * 1000;

export type NetworkLike = Pick<
  Network.NetworkState,
  "isConnected" | "isInternetReachable"
>;

/**
 * ネットにつながっているか。
 * 状態がまだ分からない（undefined）ときは「つながっている」とみなし、送ってみて判断する。
 */
export function isOnline(state: NetworkLike | null | undefined): boolean {
  if (!state) {
    return true;
  }
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/**
 * 通信できなかった系のエラーか（この場合は今回の同期をあきらめる）。
 * ログインが切れている（401）ときも、ほかのログも送れないので同じ扱いにする。
 */
function isConnectivityError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.kind === "network" ||
      error.kind === "timeout" ||
      error.kind === "server" ||
      error.kind === "unauthorized")
  );
}

async function syncOne(initial: GpsLog): Promise<void> {
  let log = initial;

  // 1. サーバーに記録を作る
  if (!log.serverId) {
    const record = await createRecord(log.title, log.startedAt);
    const serverId = String(record.id);
    log = (await setGpsLogServerId(log.localId, serverId)) ?? {
      ...log,
      serverId,
    };
    // 確認画面で端末ID のまま保存した記録を、サーバーの ID に付け替える
    await replaceTripId(log.localId, serverId);
    console.log("[gpsLogSync] CREATE RECORD", log.localId, "→", serverId);
  }
  const serverId = log.serverId as string;

  // 2. たまっている座標を送る
  for (;;) {
    const unsent = await getUnsentPoints(log.localId);
    if (unsent.length === 0) {
      break;
    }
    const batch = unsent.slice(0, UPLOAD_BATCH_SIZE);
    await addRecordLocations(
      serverId,
      batch.map((point) => ({
        latitude: point.latitude,
        longitude: point.longitude,
        recordedAt: new Date(point.timestamp).toISOString(),
      })),
    );
    await markPointsUploaded(log.localId, batch.length);
  }

  // 2b. 記録中の投稿（写真・動画・コメント）
  for (const moment of await getUnsentMoments(log.localId)) {
    try {
      await addRecordMoment(serverId, moment);
    } catch (error) {
      if (isConnectivityError(error)) {
        throw error;
      }
      // 大きすぎる・壊れたファイルなど、何度送っても通らないものはあきらめる
      console.warn("[gpsLogSync] 投稿を送れませんでした", moment.clientId, error);
    }
    await removePendingMoment(log.localId, moment.clientId);
    deleteMomentMedia(moment.mediaUri);
    // プロフィールの投稿一覧に出るので、次に開いたとき取り直させる
    invalidateCached(cacheKeys.profileFeed);
  }

  // 送っている間に記録が終わったり、ストーリーが入ったりしているので読み直す
  log = (await getGpsLog(log.localId)) ?? log;

  // 記録中のログは、ここから先（終了・詳細・投稿）はまだやらない
  if (!log.endedAt) {
    return;
  }
  const endedAt = log.endedAt;

  // 3. 終了時刻
  if (!log.endSynced) {
    await endRecord(serverId, endedAt);
    await markGpsLogEndSynced(log.localId);
  }

  // 4. ストーリー・タグ
  if (log.details && !log.detailsSynced) {
    await updateRecordDetails(serverId, log.details);
    await markGpsLogDetailsSynced(log.localId);
  }

  // 5. 予約されていたタイムライン投稿
  if (log.pendingPost) {
    await createTripPost(log.pendingPost.content, {
      ...log.pendingPost.trip,
      recordId: serverId,
    });
    await setGpsLogPendingPost(log.localId, null);
  }

  // 確認画面で確定するまでは消さない（確定時にストーリー・タグを付けるため）。
  // 確定されないまま 1 日たったものは、あきらめて消す
  if (
    !log.confirmed &&
    Date.now() - Date.parse(endedAt) < UNCONFIRMED_KEEP_MS
  ) {
    return;
  }

  // 全部済んだら端末側のログは消す（記録タブ用のキャッシュは tripStorage に残っている）
  await replaceTripId(log.localId, serverId);
  await removeGpsLog(log.localId);
  console.log("[gpsLogSync] DONE", log.localId, "→", serverId);
}

export type SyncResult = {
  /** 送り終えて端末から消したログの数 */
  completed: number;
  /** まだ端末に残っているログの数 */
  remaining: number;
  /** 通信できずに途中でやめたか */
  offline: boolean;
};

let running: Promise<SyncResult> | null = null;
let queued: Promise<SyncResult> | null = null;

async function runSync(): Promise<SyncResult> {
  const logs = await listGpsLogs();
  let completed = 0;
  let offline = false;

  for (const listed of logs) {
    let log = listed;
    try {
      // 終了ボタンを押さずに閉じられた（アプリが落ちた等）記録は、最後の座標の時刻で終わらせる
      if (!log.endedAt && !isGpsLogActive(log.localId)) {
        log =
          (await finishGpsLog(
            log.localId,
            log.lastPointAt ?? log.startedAt,
          )) ?? log;
      }
      await syncOne(log);
      if (!(await getGpsLog(log.localId))) {
        completed += 1;
      }
    } catch (error) {
      if (isConnectivityError(error)) {
        offline = true;
        break;
      }
      // このログだけの問題（400 など）。ほかのログは続けて送る
      console.warn("[gpsLogSync] ログの同期に失敗しました", log.localId, error);
    }
  }

  const remaining = (await listGpsLogs()).length;
  return { completed, remaining, offline };
}

/**
 * たまっているログを全部サーバーに送る。
 * 同時に走るのは1本だけ。走っている最中に呼ばれたら、それが終わったあとに
 * もう1回だけ走らせる（途中で足されたストーリーなども確実に送るため）。
 */
export function syncGpsLogs(): Promise<SyncResult> {
  if (!running) {
    running = runSync().finally(() => {
      running = null;
    });
    return running;
  }
  if (!queued) {
    queued = running
      .catch(() => undefined)
      .then(() => {
        queued = null;
        return syncGpsLogs();
      });
  }
  return queued;
}

/** 記録・終了時刻・ストーリー/タグ・投稿まで、サーバーに送り終えているか（座標は別に数える） */
export function isGpsLogFullySynced(log: GpsLog | null): boolean {
  return (
    log === null ||
    (log.serverId !== null &&
      log.endSynced &&
      (!log.details || log.detailsSynced) &&
      !log.pendingPost)
  );
}

/** サーバーに送るべきものが端末に残っているか（記録中のログは除く） */
async function hasPendingWork(): Promise<boolean> {
  const logs = await listGpsLogs();
  for (const log of logs) {
    if (isGpsLogActive(log.localId)) {
      continue;
    }
    if (
      !isGpsLogFullySynced(log) ||
      (await getUnsentPoints(log.localId)).length > 0 ||
      (await getUnsentMoments(log.localId)).length > 0
    ) {
      return true;
    }
  }
  return false;
}

/**
 * アプリ起動時に1回呼ぶ。
 * ネットにつながった瞬間・アプリが前面に戻ったとき・一定間隔で、
 * たまっているログをサーバーに送る。
 */
export function startGpsLogSyncService(): () => void {
  let lastOnline = true;

  const trigger = (reason: string) => {
    void syncGpsLogs().then((result) => {
      if (result.completed > 0) {
        console.log(
          `[gpsLogSync] ${reason}: ${result.completed} 件の記録をサーバーに送りました`,
        );
      }
    });
  };

  const networkSubscription = Network.addNetworkStateListener((state) => {
    const online = isOnline(state);
    if (online && !lastOnline) {
      trigger("ネット復帰");
    }
    lastOnline = online;
  });

  const appStateSubscription = AppState.addEventListener(
    "change",
    (status: AppStateStatus) => {
      if (status === "active") {
        trigger("アプリ復帰");
      }
    },
  );

  const interval = setInterval(async () => {
    if (!lastOnline || !(await hasPendingWork())) {
      return;
    }
    trigger("定期");
  }, RETRY_INTERVAL_MS);

  trigger("起動");

  return () => {
    networkSubscription.remove();
    appStateSubscription.remove();
    clearInterval(interval);
  };
}
