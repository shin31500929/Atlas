import type * as Location from "expo-location";

/** Web 版。バックグラウンドでの位置取得は無いので、画面側の watchPositionAsync だけで記録する */

export const BACKGROUND_LOCATION_TASK = "atlas-background-location";
export const MAX_ACCURACY_M = 100;

export async function requestBackgroundLocationPermission(): Promise<boolean> {
  return false;
}

export async function startBackgroundTracking(
  _logId: string,
  _onLocation: (location: Location.LocationObject) => void,
): Promise<void> {}

export async function stopBackgroundTracking(): Promise<void> {}

export function detachBackgroundTracking(): void {}

export async function stopOrphanedBackgroundTracking(): Promise<void> {}
