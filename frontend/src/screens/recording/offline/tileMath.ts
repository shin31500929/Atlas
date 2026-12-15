import type { LatLng } from "../types";

/**
 * 地図タイル（XYZ / Web メルカトル）の計算。
 * どのタイルを端末に保存しておくかを決めるのに使う。
 */

export type TileCoord = { z: number; x: number; y: number };

export type Bounds = {
  north: number;
  south: number;
  east: number;
  west: number;
};

/** Web メルカトルで表示できる緯度の限界 */
const MAX_LATITUDE = 85.05112878;

function clampLatitude(latitude: number): number {
  return Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude));
}

/** 緯度経度 → そのズームでのタイル番号 */
export function latLngToTile(point: LatLng, z: number): TileCoord {
  const n = 2 ** z;
  const lat = (clampLatitude(point.latitude) * Math.PI) / 180;

  const x = Math.floor(((point.longitude + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n,
  );

  return {
    z,
    x: Math.min(n - 1, Math.max(0, x)),
    y: Math.min(n - 1, Math.max(0, y)),
  };
}

/**
 * 複数の地点を囲む範囲を出す。
 * paddingKm だけ外側に広げる（出発地・目的地の周りも少し歩き回れるように）。
 */
export function boundsAround(points: LatLng[], paddingKm: number): Bounds | null {
  const valid = points.filter(
    (point) =>
      Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude) &&
      Math.abs(point.latitude) <= 90 &&
      Math.abs(point.longitude) <= 180,
  );
  if (valid.length === 0) {
    return null;
  }

  const latitudes = valid.map((point) => point.latitude);
  const longitudes = valid.map((point) => point.longitude);
  const north = Math.max(...latitudes);
  const south = Math.min(...latitudes);
  const centerLat = (north + south) / 2;

  // 緯度1度 ≒ 111km、経度1度 ≒ 111km × cos(緯度)
  const padLat = paddingKm / 111;
  const padLng =
    paddingKm / (111 * Math.max(0.1, Math.cos((centerLat * Math.PI) / 180)));

  return {
    north: clampLatitude(north + padLat),
    south: clampLatitude(south - padLat),
    east: Math.min(180, Math.max(...longitudes) + padLng),
    west: Math.max(-180, Math.min(...longitudes) - padLng),
  };
}

/** 範囲に含まれるタイルを、指定したズームについて全部並べる */
export function tilesInBounds(bounds: Bounds, z: number): TileCoord[] {
  const topLeft = latLngToTile(
    { latitude: bounds.north, longitude: bounds.west },
    z,
  );
  const bottomRight = latLngToTile(
    { latitude: bounds.south, longitude: bounds.east },
    z,
  );

  const tiles: TileCoord[] = [];
  for (let x = topLeft.x; x <= bottomRight.x; x += 1) {
    for (let y = topLeft.y; y <= bottomRight.y; y += 1) {
      tiles.push({ z, x, y });
    }
  }
  return tiles;
}

export function countTilesInBounds(bounds: Bounds, z: number): number {
  const topLeft = latLngToTile(
    { latitude: bounds.north, longitude: bounds.west },
    z,
  );
  const bottomRight = latLngToTile(
    { latitude: bounds.south, longitude: bounds.east },
    z,
  );
  return (
    (bottomRight.x - topLeft.x + 1) * (bottomRight.y - topLeft.y + 1)
  );
}

/**
 * 保存するタイルの一覧を作る。
 * 低いズームから順に足していき、maxTiles を超えるズームはまるごと諦める
 * （遠い目的地で何万枚もダウンロードしないように）。
 */
export function planTiles(
  bounds: Bounds,
  minZoom: number,
  maxZoom: number,
  maxTiles: number,
): { tiles: TileCoord[]; maxZoomIncluded: number | null } {
  const tiles: TileCoord[] = [];
  let maxZoomIncluded: number | null = null;

  for (let z = minZoom; z <= maxZoom; z += 1) {
    const count = countTilesInBounds(bounds, z);
    if (tiles.length + count > maxTiles) {
      break;
    }
    tiles.push(...tilesInBounds(bounds, z));
    maxZoomIncluded = z;
  }

  return { tiles, maxZoomIncluded };
}

/** "{z}/{x}/{y}" 形式のテンプレートにタイル番号を入れる */
export function fillTileTemplate(template: string, tile: TileCoord): string {
  return template
    .replace("{z}", String(tile.z))
    .replace("{x}", String(tile.x))
    .replace("{y}", String(tile.y));
}
