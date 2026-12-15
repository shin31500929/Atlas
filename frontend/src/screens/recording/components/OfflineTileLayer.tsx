import { View, Text, StyleSheet } from "react-native";
import { LocalTile } from "react-native-maps";
import {
  MAP_TILE_ATTRIBUTION,
  getOfflineTilePathTemplate,
} from "../offline/offlineMapTiles";

type OfflineTileLayerProps = {
  /** true のときだけ端末に保存した地図を重ねる（オフライン時） */
  visible: boolean;
};

/**
 * 端末に保存しておいた地図タイルを MapView に重ねる。
 * MapView の子として置く。保存していない場所は何も描かれない。
 */
function OfflineTileLayer({ visible }: OfflineTileLayerProps) {
  if (!visible) {
    return null;
  }

  return (
    <LocalTile pathTemplate={getOfflineTilePathTemplate()} tileSize={256} />
  );
}

/** 保存した地図を表示しているときに、地図の隅に出す出典 */
export function OfflineTileAttribution({ visible }: OfflineTileLayerProps) {
  if (!visible) {
    return null;
  }

  return (
    <View style={styles.attribution} pointerEvents="none">
      <Text style={styles.attributionText}>
        オフライン地図 · {MAP_TILE_ATTRIBUTION}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  attribution: {
    position: "absolute",
    right: 6,
    bottom: 6,
    backgroundColor: "rgba(255,255,255,0.85)",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  attributionText: {
    fontSize: 10,
    color: "#333",
  },
});

export default OfflineTileLayer;
