import * as Location from "expo-location";
import * as Network from "expo-network";
import * as TaskManager from "expo-task-manager";
import type { GeoPoint } from "../types";
import { appendGpsPoints } from "./gpsLogStore";
import { isOnline, syncGpsLogs } from "./gpsLogSync";

/**
 * 画面ロック中・バックグラウンドでも GPS を取り続けるためのタスク。
 *
 * expo-location の startLocationUpdatesAsync は、アプリが前面にいるときも
 * 裏にいるとき（画面ロック中）も、ここで定義したタスクに座標を渡してくる。
 * タスクは受け取った座標を端末のログ（gpsLogStore）にそのまま書く。
 * ネットがあれば、ときどきサーバーにも送る。
 *
 * 記録画面が開いていれば、画面の表示（距離・速度・地図）用にも座標を渡す。
 *
 * TaskManager.defineTask はアプリ起動時に読み込まれる場所（トップレベル）で
 * 呼ぶ必要があるので、App.tsx からこのファイルを import している。
 */

export const BACKGROUND_LOCATION_TASK = "atlas-background-location";

/** バックグラウンドからサーバーに送る間隔の下限 */
const BACKGROUND_UPLOAD_INTERVAL_MS = 30_000;
/** これより精度が悪い（誤差が大きい）点は捨てる（m） */
export const MAX_ACCURACY_M = 100;

type LocationListener = (location: Location.LocationObject) => void;

/** いま書き込み先になっている端末ログ */
let activeLogId: string | null = null;
let listener: LocationListener | null = null;
let lastUploadAt = 0;

type LocationTaskData = { locations: Location.LocationObject[] };

TaskManager.defineTask<LocationTaskData>(
  BACKGROUND_LOCATION_TASK,
  async ({ data, error }) => {
    if (error) {
      console.warn("[backgroundLocation] error", error.message);
      return;
    }
    const logId = activeLogId;
    const locations = data?.locations ?? [];
    if (!logId || locations.length === 0) {
      return;
    }

    const accepted = [...locations]
      .sort((a, b) => a.timestamp - b.timestamp)
      .filter(
        (location) =>
          location.coords.accuracy == null ||
          location.coords.accuracy <= MAX_ACCURACY_M,
      );

    const points: GeoPoint[] = accepted.map((location) => ({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      timestamp: location.timestamp,
    }));

    try {
      await appendGpsPoints(logId, points);
    } catch (storeError) {
      console.error("[backgroundLocation] 端末への保存に失敗", storeError);
    }

    // 記録画面が開いていれば、表示の更新用に渡す
    if (listener) {
      accepted.forEach((location) => listener?.(location));
    }

    // 画面ロック中は画面側のタイマーが止まることがあるので、ここからも送る
    const now = Date.now();
    if (now - lastUploadAt >= BACKGROUND_UPLOAD_INTERVAL_MS) {
      lastUploadAt = now;
      try {
        if (isOnline(await Network.getNetworkStateAsync())) {
          await syncGpsLogs();
        }
      } catch {
        // オフラインなど。端末に残っているので次の機会に送る
      }
    }
  },
);

/** 端末の位置情報を「常に許可」してもらう（ダメなら false） */
export async function requestBackgroundLocationPermission(): Promise<boolean> {
  try {
    const { status } = await Location.requestBackgroundPermissionsAsync();
    return status === "granted";
  } catch (error) {
    console.warn("[backgroundLocation] 権限の確認に失敗", error);
    return false;
  }
}

/**
 * バックグラウンドでも座標を取り始める。
 * 取った座標は logId の端末ログに書かれ、onLocation にも渡される。
 */
export async function startBackgroundTracking(
  logId: string,
  onLocation: LocationListener,
): Promise<void> {
  activeLogId = logId;
  listener = onLocation;

  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 1000,
    distanceInterval: 5,
    activityType: Location.ActivityType.OtherNavigation,
    // iOS: 止まっていても勝手に更新を止めない / 画面上部に位置情報の利用中表示を出す
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    // Android: 裏で動かすための常駐通知
    foregroundService: {
      notificationTitle: "Atlas で移動を記録中",
      notificationBody: "画面をロックしても記録を続けます",
      notificationColor: "#3A7D7E",
      killServiceOnDestroy: true,
    },
  });
}

/** 座標を取るのをやめる（一時停止・終了時） */
export async function stopBackgroundTracking(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch (error) {
    console.warn("[backgroundLocation] 停止に失敗", error);
  }
}

/** 記録を終えたら書き込み先を外す */
export function detachBackgroundTracking(): void {
  activeLogId = null;
  listener = null;
}

/**
 * アプリ起動時に呼ぶ。
 * 前回アプリが落ちたなどで位置の取得だけが残っていたら止める
 * （起動直後はどの記録にも書き込み先が無いため）。
 */
export async function stopOrphanedBackgroundTracking(): Promise<void> {
  if (activeLogId) {
    return;
  }
  await stopBackgroundTracking();
}
