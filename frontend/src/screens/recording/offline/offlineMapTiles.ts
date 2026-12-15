import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import type { LatLng } from "../types";
import {
  boundsAround,
  fillTileTemplate,
  planTiles,
  type Bounds,
  type TileCoord,
} from "./tileMath";

/**
 * オフライン用の地図タイルを端末に保存しておく。
 *
 * 記録を始めるとき（ネットにつながっているうち）に、出発地〜目的地の周りの
 * タイルをダウンロードして端末に置く。圏外に入ったら記録画面の地図は
 * このタイル（react-native-maps の LocalTile）で表示し、その上にGPSログを描く。
 *
 * タイルの配信元は EXPO_PUBLIC_MAP_TILE_URL で変えられる。
 * 未設定なら国土地理院の標準地図（出典表示: 国土地理院）を使う。
 * 配信元の利用規約に反しないよう、1回にダウンロードする枚数には上限を付けている。
 */

export const MAP_TILE_URL =
  process.env.EXPO_PUBLIC_MAP_TILE_URL ||
  "https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png";

export const MAP_TILE_ATTRIBUTION =
  process.env.EXPO_PUBLIC_MAP_TILE_ATTRIBUTION || "出典: 国土地理院";

/** 保存するズームの範囲（12: 市区町村 〜 16: 路地まで） */
export const OFFLINE_MIN_ZOOM = 12;
export const OFFLINE_MAX_ZOOM = 16;
/** 1回の保存で取る最大枚数（標準地図で1枚 10〜30KB 程度 → 最大でも十数MB） */
export const OFFLINE_MAX_TILES = 800;
/** 出発地・目的地からどれだけ外側まで取るか */
export const OFFLINE_PADDING_KM = 1;

const DOWNLOAD_CONCURRENCY = 4;
const META_KEY = "@atlas/offline-map";

export type OfflineMapArea = {
  bounds: Bounds;
  maxZoom: number;
  savedAt: string;
};

export type OfflineMapMeta = {
  areas: OfflineMapArea[];
};

export type DownloadProgress = {
  done: number;
  total: number;
  failed: number;
};

export type DownloadResult = DownloadProgress & {
  /** 実際に保存できた一番細かいズーム（範囲が広すぎると下がる） */
  maxZoom: number | null;
};

function tilesRoot(): Directory {
  return new Directory(Paths.document, "offline-map", "tiles");
}

function tileFile(tile: TileCoord): File {
  return new File(
    tilesRoot(),
    String(tile.z),
    String(tile.x),
    `${tile.y}.png`,
  );
}

/** file:///... の URI を、LocalTile が読めるふつうのパスにする */
function uriToPath(uri: string): string {
  return decodeURI(uri.replace(/^file:\/\//, "")).replace(/\/+$/, "");
}

/** LocalTile の pathTemplate に渡す値 */
export function getOfflineTilePathTemplate(): string {
  return `${uriToPath(tilesRoot().uri)}/{z}/{x}/{y}.png`;
}

export async function getOfflineMapMeta(): Promise<OfflineMapMeta> {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    const parsed = raw ? (JSON.parse(raw) as OfflineMapMeta) : null;
    return parsed && Array.isArray(parsed.areas) ? parsed : { areas: [] };
  } catch {
    return { areas: [] };
  }
}

/** 地図を1枚でも保存してあるか */
export async function hasOfflineMap(): Promise<boolean> {
  const meta = await getOfflineMapMeta();
  return meta.areas.length > 0;
}

async function downloadTile(tile: TileCoord): Promise<void> {
  const file = tileFile(tile);
  if (file.exists) {
    return;
  }

  new Directory(tilesRoot(), String(tile.z), String(tile.x)).create({
    intermediates: true,
    idempotent: true,
  });

  await File.downloadFileAsync(fillTileTemplate(MAP_TILE_URL, tile), file, {
    idempotent: true,
  });
}

/**
 * 指定した地点（出発地・目的地など）の周りの地図タイルを保存する。
 * すでに保存済みのタイルは取り直さない。
 */
export async function downloadOfflineMap(
  points: LatLng[],
  onProgress?: (progress: DownloadProgress) => void,
): Promise<DownloadResult> {
  const bounds = boundsAround(points, OFFLINE_PADDING_KM);
  if (!bounds) {
    return { done: 0, total: 0, failed: 0, maxZoom: null };
  }

  const { tiles, maxZoomIncluded } = planTiles(
    bounds,
    OFFLINE_MIN_ZOOM,
    OFFLINE_MAX_ZOOM,
    OFFLINE_MAX_TILES,
  );

  const progress: DownloadProgress = {
    done: 0,
    total: tiles.length,
    failed: 0,
  };
  onProgress?.({ ...progress });

  let cursor = 0;
  const worker = async () => {
    while (cursor < tiles.length) {
      const tile = tiles[cursor];
      cursor += 1;
      try {
        await downloadTile(tile);
      } catch (error) {
        progress.failed += 1;
        if (progress.failed === 1) {
          console.warn("[offlineMap] タイルの保存に失敗しました", error);
        }
      }
      progress.done += 1;
      onProgress?.({ ...progress });
    }
  };

  await Promise.all(
    Array.from({ length: DOWNLOAD_CONCURRENCY }, () => worker()),
  );

  if (maxZoomIncluded != null && progress.failed < progress.total) {
    const meta = await getOfflineMapMeta();
    meta.areas.push({
      bounds,
      maxZoom: maxZoomIncluded,
      savedAt: new Date().toISOString(),
    });
    // 古いものから捨てて、記録は直近 20 件ぶんだけ持つ
    meta.areas = meta.areas.slice(-20);
    await AsyncStorage.setItem(META_KEY, JSON.stringify(meta));
  }

  return { ...progress, maxZoom: maxZoomIncluded };
}

/** 保存した地図をすべて消す */
export async function clearOfflineMap(): Promise<void> {
  const root = tilesRoot();
  if (root.exists) {
    root.delete();
  }
  await AsyncStorage.removeItem(META_KEY);
}
