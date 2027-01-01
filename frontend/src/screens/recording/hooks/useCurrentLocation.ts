import { useEffect, useState } from "react";
import * as Location from "expo-location";
import { DEFAULT_TOKYO, isInJapan } from "../constants";
import type { LatLng } from "../types";

export type CurrentLocationState = {
  location: LatLng | null;
  loading: boolean;
  /** 取れなかったときなどに出すメッセージ */
  error: string | null;
  /** GPS が使えず東京駅付近に差し替えたか */
  usingTokyoFallback: boolean;
};

/**
 * 記録開始前の現在地を1回だけ取る。
 * 許可がない・海外（シミュレータ）・失敗したときは東京駅付近にする。
 */
export function useCurrentLocation(): CurrentLocationState {
  const [state, setState] = useState<CurrentLocationState>({
    location: null,
    loading: true,
    error: null,
    usingTokyoFallback: false,
  });

  useEffect(() => {
    let mounted = true;

    const fallback = (error: string) => {
      if (mounted) {
        setState({
          location: DEFAULT_TOKYO,
          loading: false,
          error,
          usingTokyoFallback: true,
        });
      }
    };

    const init = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          fallback("位置情報の許可が必要です。東京駅付近を現在地として表示します。");
          return;
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const gps: LatLng = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };

        if (!isInJapan(gps)) {
          // シミュレータの海外デフォルト位置などを東京に補正
          fallback("GPSが日本外だったため、現在地を東京駅付近に設定しました。");
          return;
        }

        if (mounted) {
          setState({
            location: gps,
            loading: false,
            error: null,
            usingTokyoFallback: false,
          });
        }
      } catch {
        fallback("現在地の取得に失敗したため、東京駅付近を表示しています。");
      }
    };

    init();

    return () => {
      mounted = false;
    };
  }, []);

  return state;
}
