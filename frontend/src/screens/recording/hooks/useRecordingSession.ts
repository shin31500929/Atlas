import * as Location from "expo-location";
import { useNetworkState } from "expo-network";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  appendGpsPoints,
  countUnsentPoints,
  createGpsLog,
  finishGpsLog,
  getGpsLog,
  setGpsLogActive,
  subscribeGpsLogs,
} from "../offline/gpsLogStore";
import { isOnline, syncGpsLogs } from "../offline/gpsLogSync";
import {
  downloadOfflineMap,
  type DownloadProgress,
} from "../offline/offlineMapTiles";
import type {
  GeoPoint,
  GpsStatus,
  LatLng,
  RecordingSession,
  RecordingStats,
} from "../types";
import { haversineDistance, msToKmh } from "../utils";

/**
 * 実際の GPS で移動ログをとるフック。
 *
 * 座標の流れ:
 *   GPS → 端末のログ（gpsLogStore）に書く → ネットがあればサーバー（本ログ）へ送る
 *
 * ネットが無い間は端末にたまり続け、つながった時点で gpsLogSync がまとめて
 * サーバーの記録に書き足す。記録の開始時にネットが無くても記録は始められる
 * （サーバーの記録は、つながったときに作られる）。
 *
 * あわせて、記録の開始時（ネットがあるうち）に出発地〜目的地の周りの地図を
 * 端末に保存しておき、圏外でも地図の上に軌跡を描けるようにする。
 */

const INITIAL_STATS: RecordingStats = {
  elapsedMs: 0,
  distanceKm: 0,
  currentSpeedKmh: 0,
  maxSpeedKmh: 0,
};

/** 端末のログへ書き込む間隔（1点ずつ書くと重いのでまとめる） */
const FLUSH_INTERVAL_MS = 5_000;
/** ネットがあるとき、サーバーへ送る間隔 */
const UPLOAD_INTERVAL_MS = 10_000;
/** これより精度が悪い（誤差が大きい）点は捨てる（m） */
const MAX_ACCURACY_M = 100;
/** GPS の飛びとみなす速さ（km/h）。これを超える移動は距離に足さない */
const MAX_PLAUSIBLE_SPEED_KMH = 400;

type UseRecordingSessionOptions = {
  destination?: LatLng;
  startLocation?: LatLng;
};

export type OfflineMapStatus =
  | { state: "idle" }
  | { state: "downloading"; progress: DownloadProgress }
  | { state: "ready"; tiles: number }
  | { state: "skipped"; reason: string }
  | { state: "failed" };

export type StopResult = {
  session: RecordingSession;
  /** 端末のログ ID */
  logId: string | null;
  /** サーバーの記録 ID（まだ作れていなければ null） */
  recordId: string | null;
};

export function useRecordingSession(options: UseRecordingSessionOptions = {}) {
  const { destination, startLocation } = options;

  const network = useNetworkState();
  const online = isOnline(network);
  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  const [stats, setStats] = useState<RecordingStats>(INITIAL_STATS);
  const [route, setRoute] = useState<GeoPoint[]>([]);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("idle");
  const [isPaused, setIsPaused] = useState(false);
  const [logId, setLogId] = useState<string | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const [unsentCount, setUnsentCount] = useState(0);
  const [offlineMap, setOfflineMap] = useState<OfflineMapStatus>({
    state: "idle",
  });

  const statsRef = useRef<RecordingStats>(INITIAL_STATS);
  const routeRef = useRef<GeoPoint[]>([]);
  const bufferRef = useRef<GeoPoint[]>([]);
  const isPausedRef = useRef(false);
  const stoppedRef = useRef(false);
  const logIdRef = useRef<string | null>(null);
  const lastPointRef = useRef<GeoPoint | null>(null);
  const startedAtRef = useRef<string>(new Date().toISOString());
  const startLocationRef = useRef<LatLng | undefined>(startLocation);
  const destinationRef = useRef<LatLng | undefined>(destination);
  const watchRef = useRef<Location.LocationSubscription | null>(null);

  const updateStats = useCallback(
    (updater: (prev: RecordingStats) => RecordingStats) => {
      const next = updater(statsRef.current);
      statsRef.current = next;
      setStats(next);
    },
    [],
  );

  /** バッファにたまった座標を端末のログに書く */
  const flush = useCallback(async () => {
    const id = logIdRef.current;
    if (!id || bufferRef.current.length === 0) {
      return;
    }
    const points = bufferRef.current;
    bufferRef.current = [];
    try {
      await appendGpsPoints(id, points);
    } catch (error) {
      // 書けなかった分は戻して次回また書く
      bufferRef.current = [...points, ...bufferRef.current];
      console.error("[recording] 端末へのGPSログ保存に失敗", error);
    }
  }, []);

  /** 端末のログをサーバーへ送る（ネットがあるときだけ） */
  const upload = useCallback(async () => {
    await flush();
    if (!onlineRef.current) {
      return;
    }
    await syncGpsLogs();
  }, [flush]);

  const handleLocation = useCallback(
    (location: Location.LocationObject) => {
      if (isPausedRef.current || stoppedRef.current) {
        return;
      }
      const { coords } = location;
      if (coords.accuracy != null && coords.accuracy > MAX_ACCURACY_M) {
        return;
      }

      const point: GeoPoint = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        timestamp: location.timestamp,
      };

      if (!startLocationRef.current) {
        startLocationRef.current = {
          latitude: point.latitude,
          longitude: point.longitude,
        };
      }

      const previous = lastPointRef.current;
      let distanceDeltaKm = 0;
      let derivedSpeedKmh = 0;
      if (previous) {
        distanceDeltaKm = haversineDistance(previous, point);
        const hours = (point.timestamp - previous.timestamp) / 3_600_000;
        derivedSpeedKmh = hours > 0 ? distanceDeltaKm / hours : 0;
        if (derivedSpeedKmh > MAX_PLAUSIBLE_SPEED_KMH) {
          // GPS が飛んだ点。ログには残すが距離・速度には入れない
          distanceDeltaKm = 0;
          derivedSpeedKmh = 0;
        }
      }
      lastPointRef.current = point;

      // 端末が速度を出してくれないときは、前の点との差から出す
      const speedKmh =
        coords.speed != null && coords.speed >= 0
          ? msToKmh(coords.speed)
          : derivedSpeedKmh;

      routeRef.current = [...routeRef.current, point];
      setRoute(routeRef.current);
      bufferRef.current.push(point);

      updateStats((prev) => ({
        ...prev,
        distanceKm: prev.distanceKm + distanceDeltaKm,
        currentSpeedKmh: speedKmh,
        maxSpeedKmh: Math.max(prev.maxSpeedKmh, speedKmh),
      }));

      setGpsStatus("active");
    },
    [updateStats],
  );

  // 記録の開始〜終了
  useEffect(() => {
    let mounted = true;
    const timers: ReturnType<typeof setInterval>[] = [];

    const init = async () => {
      startedAtRef.current = new Date().toISOString();
      setGpsStatus("acquiring");

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!mounted) {
        return;
      }
      if (status !== "granted") {
        setGpsStatus("denied");
        return;
      }

      // 端末側のログを先に作る（ネットが無くても必ず作れる）
      const log = await createGpsLog("移動記録", startedAtRef.current);
      if (!mounted) {
        setGpsLogActive(log.localId, false);
        return;
      }
      logIdRef.current = log.localId;
      setLogId(log.localId);

      // サーバーに記録を作ってみる（オフラインなら後で作られる）
      if (onlineRef.current) {
        void syncGpsLogs();
      }

      watchRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 5,
        },
        handleLocation,
      );
      if (!mounted) {
        watchRef.current.remove();
        watchRef.current = null;
        return;
      }

      timers.push(
        setInterval(() => {
          if (!isPausedRef.current) {
            updateStats((prev) => ({
              ...prev,
              elapsedMs: prev.elapsedMs + 1000,
            }));
          }
        }, 1000),
        setInterval(() => void flush(), FLUSH_INTERVAL_MS),
        setInterval(() => void upload(), UPLOAD_INTERVAL_MS),
      );
    };

    init().catch((error) => {
      console.error("[recording] 記録の開始に失敗", error);
      if (mounted) {
        setGpsStatus("denied");
      }
    });

    return () => {
      mounted = false;
      watchRef.current?.remove();
      watchRef.current = null;
      timers.forEach(clearInterval);
      // 画面を閉じても、たまっている分は端末に書いておく。
      // 終了ボタンを押さずに閉じた記録は、次の同期で最後の座標の時刻で終わらせる
      const id = logIdRef.current;
      void flush().finally(() => {
        if (id) {
          setGpsLogActive(id, false);
        }
      });
    };
  }, [flush, handleLocation, updateStats, upload]);

  // 圏外に備えて、出発地〜目的地の周りの地図を端末に保存しておく
  useEffect(() => {
    let mounted = true;
    const points = [startLocation, destination].filter(
      (point): point is LatLng => point != null,
    );

    if (points.length === 0) {
      setOfflineMap({ state: "skipped", reason: "位置が未設定" });
      return;
    }
    if (!onlineRef.current) {
      setOfflineMap({ state: "skipped", reason: "オフライン" });
      return;
    }

    downloadOfflineMap(points, (progress) => {
      if (mounted) {
        setOfflineMap({ state: "downloading", progress });
      }
    })
      .then((result) => {
        if (!mounted) {
          return;
        }
        if (result.total === 0) {
          setOfflineMap({ state: "skipped", reason: "対応していない環境" });
        } else if (result.failed >= result.total) {
          setOfflineMap({ state: "failed" });
        } else {
          setOfflineMap({
            state: "ready",
            tiles: result.total - result.failed,
          });
        }
      })
      .catch((error) => {
        console.warn("[recording] オフライン地図の保存に失敗", error);
        if (mounted) {
          setOfflineMap({ state: "failed" });
        }
      });

    return () => {
      mounted = false;
    };
    // 記録開始時の1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ネットが戻ったらすぐ送る
  useEffect(() => {
    if (online && logIdRef.current) {
      void upload();
    }
  }, [online, upload]);

  // 未送信の件数とサーバーの記録 ID を画面に出す
  useEffect(() => {
    if (!logId) {
      return;
    }
    let mounted = true;
    const refresh = async () => {
      const [log, unsent] = await Promise.all([
        getGpsLog(logId),
        countUnsentPoints(logId),
      ]);
      if (!mounted) {
        return;
      }
      setUnsentCount(unsent + bufferRef.current.length);
      if (log?.serverId) {
        setRecordId(log.serverId);
      }
    };
    void refresh();
    const unsubscribe = subscribeGpsLogs(() => void refresh());
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [logId]);

  const pause = useCallback(() => {
    isPausedRef.current = true;
    setIsPaused(true);
  }, []);

  const resume = useCallback(() => {
    isPausedRef.current = false;
    // 一時停止中に移動した分は距離に入れない
    lastPointRef.current = null;
    setIsPaused(false);
  }, []);

  const stop = useCallback(async (): Promise<StopResult> => {
    stoppedRef.current = true;
    isPausedRef.current = true;
    setIsPaused(true);
    watchRef.current?.remove();
    watchRef.current = null;

    const endedAt = new Date().toISOString();
    const id = logIdRef.current;
    let serverId: string | null = null;

    if (id) {
      await flush();
      await finishGpsLog(id, endedAt);
      setGpsLogActive(id, false);
      if (onlineRef.current) {
        // つながっていれば、ここで座標と終了時刻まで送っておく
        await syncGpsLogs().catch(() => undefined);
      }
      serverId = (await getGpsLog(id))?.serverId ?? null;
    }

    const route = routeRef.current;
    const lastPoint = route[route.length - 1];

    return {
      session: {
        ...statsRef.current,
        route,
        status: "stopped",
        startLocation: startLocationRef.current ?? route[0],
        goalLocation:
          destinationRef.current ??
          (lastPoint
            ? { latitude: lastPoint.latitude, longitude: lastPoint.longitude }
            : undefined),
        startedAt: startedAtRef.current,
        endedAt,
      },
      logId: id,
      recordId: serverId,
    };
  }, [flush]);

  return {
    stats,
    route,
    gpsStatus,
    isPaused,
    online,
    logId,
    recordId,
    unsentCount,
    offlineMap,
    pause,
    resume,
    stop,
  };
}
