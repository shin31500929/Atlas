import { View, Text, StyleSheet } from "react-native";
import type { GeoPoint, LatLng, MomentPin } from "../types";
import { COLORS } from "../constants";

type LiveRecordingMapProps = {
  route: GeoPoint[];
  startLocation?: LatLng;
  goalLocation?: LatLng;
  offline: boolean;
  moments?: MomentPin[];
};

/** Web では react-native-maps が使えないので、地点数だけ出す */
function LiveRecordingMap({ route, offline }: LiveRecordingMapProps) {
  const last = route[route.length - 1];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>地図プレビュー</Text>
      <Text style={styles.detail}>
        Web では地図を表示できません（{route.length} 地点を記録）
      </Text>
      {last ? (
        <Text style={styles.detail}>
          現在地: {last.latitude.toFixed(5)}, {last.longitude.toFixed(5)}
        </Text>
      ) : null}
      {offline ? (
        <Text style={styles.detail}>オフライン: 端末に記録しています</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 240,
    borderRadius: 12,
    backgroundColor: COLORS.mapPlaceholder,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
  },
  detail: {
    fontSize: 13,
    color: COLORS.text,
    textAlign: "center",
  },
});

export default LiveRecordingMap;
