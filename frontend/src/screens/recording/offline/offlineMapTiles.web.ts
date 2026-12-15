import type { LatLng } from "../types";
import type {
  DownloadProgress,
  DownloadResult,
  OfflineMapMeta,
} from "./offlineMapTiles";

/**
 * Web 版。expo-file-system が Web に対応していないので、地図の保存はしない
 * （Web ではそもそも react-native-maps の地図を出していない）。
 */

export const MAP_TILE_URL =
  process.env.EXPO_PUBLIC_MAP_TILE_URL ||
  "https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png";

export const MAP_TILE_ATTRIBUTION =
  process.env.EXPO_PUBLIC_MAP_TILE_ATTRIBUTION || "出典: 国土地理院";

export function getOfflineTilePathTemplate(): string {
  return "";
}

export async function getOfflineMapMeta(): Promise<OfflineMapMeta> {
  return { areas: [] };
}

export async function hasOfflineMap(): Promise<boolean> {
  return false;
}

export async function downloadOfflineMap(
  _points: LatLng[],
  _onProgress?: (progress: DownloadProgress) => void,
): Promise<DownloadResult> {
  return { done: 0, total: 0, failed: 0, maxZoom: null };
}

export async function clearOfflineMap(): Promise<void> {}
