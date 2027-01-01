import { useEffect, useMemo, useRef } from "react";
import { View, StyleSheet } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from "react-native-maps";
import type { GeoPoint, LatLng, MomentPin } from "../types";
import { COLORS, DEFAULT_TOKYO } from "../constants";
import OfflineTileLayer, { OfflineTileAttribution } from "./OfflineTileLayer";

type LiveRecordingMapProps = {
  route: GeoPoint[];
  startLocation?: LatLng;
  goalLocation?: LatLng;
  /** オフラインなら端末に保存しておいた地図を重ねて表示する */
  offline: boolean;
  /** 記録中に投稿した場所 */
  moments?: MomentPin[];
};

function isValidCoord(p: LatLng | undefined): p is LatLng {
  return (
    p != null &&
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180
  );
}

/**
 * 記録中に出す地図。いまの位置を追いかけながら、GPS ログを線で描く。
 * オフラインのときは、記録開始時に保存しておいた地図タイルの上に描く。
 */
function LiveRecordingMap({
  route,
  startLocation,
  goalLocation,
  offline,
  moments,
}: LiveRecordingMapProps) {
  const mapRef = useRef<MapView>(null);

  const coordinates = useMemo(
    () =>
      route.filter(isValidCoord).map((point) => ({
        latitude: point.latitude,
        longitude: point.longitude,
      })),
    [route],
  );

  const current = coordinates[coordinates.length - 1];
  const start = coordinates[0] ?? (isValidCoord(startLocation) ? startLocation : undefined);
  const center = current ?? start ?? DEFAULT_TOKYO;

  // 新しい点が来たら地図の中心をそこへ動かす
  useEffect(() => {
    if (!current) {
      return;
    }
    mapRef.current?.animateCamera({ center: current }, { duration: 500 });
  }, [current]);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        initialRegion={{
          latitude: center.latitude,
          longitude: center.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        }}
        showsUserLocation
        rotateEnabled={false}
        pitchEnabled={false}
      >
        <OfflineTileLayer visible={offline} />
        {coordinates.length > 1 ? (
          <Polyline
            coordinates={coordinates}
            strokeColor="#2196F3"
            strokeWidth={4}
          />
        ) : null}
        {start ? <Marker coordinate={start} pinColor="green" title="開始" /> : null}
        {isValidCoord(goalLocation) ? (
          <Marker coordinate={goalLocation} pinColor="red" title="目的地" />
        ) : null}
        {moments?.map((moment, index) =>
          isValidCoord(moment) ? (
            <Marker
              key={moment.key}
              coordinate={{ latitude: moment.latitude, longitude: moment.longitude }}
              pinColor={COLORS.primary}
              title={moment.label ?? `投稿 ${index + 1}`}
              description={moment.comment || undefined}
            />
          ) : null,
        )}
      </MapView>
      <OfflineTileAttribution visible={offline} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 240,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: COLORS.mapPlaceholder,
  },
  map: {
    width: "100%",
    height: "100%",
  },
});

export default LiveRecordingMap;
