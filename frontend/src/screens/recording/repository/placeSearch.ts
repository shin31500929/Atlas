import { Platform } from "react-native";
import * as Location from "expo-location";
import type { LatLng } from "../types";

/** 端末の地名検索（ジオコーディング）は iOS / Android だけで使える */
export const PLACE_SEARCH_AVAILABLE = Platform.OS !== "web";

/** 場所の名前や住所から座標を探す。見つからなければ null */
export async function searchPlace(query: string): Promise<LatLng | null> {
  const text = query.trim();
  if (!text || !PLACE_SEARCH_AVAILABLE) {
    return null;
  }
  try {
    const [first] = await Location.geocodeAsync(text);
    return first ? { latitude: first.latitude, longitude: first.longitude } : null;
  } catch {
    return null;
  }
}

/** 座標から「吉祥寺本町」のような短い地名を作る。取れなければ null */
export async function describePlace(coord: LatLng): Promise<string | null> {
  if (!PLACE_SEARCH_AVAILABLE) {
    return null;
  }
  try {
    const [address] = await Location.reverseGeocodeAsync(coord);
    if (!address) {
      return null;
    }
    return address.name ?? address.district ?? address.city ?? null;
  } catch {
    return null;
  }
}
