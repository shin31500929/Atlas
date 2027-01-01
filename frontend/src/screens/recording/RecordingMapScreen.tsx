import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  Text,
  StyleSheet,
  View,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type RootStackParamList from "../../navigation/type";
import MomentList from "./components/MomentList";
import RecordingMap from "./components/RecordingMap";
import StatCard from "./components/StatCard";
import { COLORS, MOCK_SESSION, MOCK_TRIP } from "./constants";
import { useRecordMoments } from "./hooks/useRecordMoments";
import { findTripRecord } from "./repository/tripRepository";
import type { MomentPin, TripRecord } from "./types";
import {
  formatDistance,
  formatElapsedTime,
  formatSpeed,
} from "./utils";

type Props = NativeStackScreenProps<RootStackParamList, "RecordingMap">;

function RecordingMapScreen({ route }: Props) {
  const passedTrip = route.params?.trip;
  const recordId = route.params?.recordId;

  // 記録タブからは trip がそのまま渡ってくる。
  // タイムラインの投稿からは recordId だけ渡ってくるので、ここで取り直す。
  const [trip, setTrip] = useState<TripRecord | undefined>(passedTrip);
  const [loading, setLoading] = useState(!passedTrip && !!recordId);
  const [notFound, setNotFound] = useState(false);

  // 記録中の投稿（写真・動画・コメント）。サンプルの記録には無い
  const momentsRecordId =
    trip?.id && trip.id !== MOCK_TRIP.id ? trip.id : recordId;
  const { moments, removeMoment } = useRecordMoments(momentsRecordId);
  const momentPins = useMemo<MomentPin[]>(
    () =>
      moments.flatMap((moment, index) =>
        moment.latitude != null && moment.longitude != null
          ? [
              {
                key: moment.key,
                comment: moment.comment,
                label: `投稿 ${index + 1}`,
                latitude: moment.latitude,
                longitude: moment.longitude,
              },
            ]
          : [],
      ),
    [moments],
  );

  useEffect(() => {
    if (passedTrip || !recordId) {
      return;
    }

    let active = true;

    const load = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const found = await findTripRecord(recordId);
        if (!active) {
          return;
        }
        if (found) {
          setTrip(found);
        } else {
          setNotFound(true);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [passedTrip, recordId]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} size="large" />
          <Text style={styles.centerText}>記録を読み込んでいます...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (notFound) {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <View style={styles.center}>
          <Text style={styles.centerText}>
            この記録は見つかりませんでした。{"\n"}
            削除されたか、サーバーに接続できていません。
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const routePoints = trip?.route ?? MOCK_SESSION.route;
  const goalLocation = trip?.goalLocation ?? MOCK_SESSION.goalLocation;
  const distanceKm = trip?.distanceKm ?? MOCK_SESSION.distanceKm;
  const maxSpeedKmh = trip?.maxSpeedKmh ?? MOCK_SESSION.maxSpeedKmh;
  const elapsedMs = trip?.elapsedMs ?? MOCK_SESSION.elapsedMs;
  // trip があるときはその内容のみ（未入力なら表示しない）。モックは trip 未指定時だけ使う
  const story = trip ? trip.story : MOCK_SESSION.story;
  const tags = trip ? (trip.tags ?? []) : (MOCK_SESSION.tags ?? []);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <RecordingMap
          route={routePoints}
          goalLocation={goalLocation}
          moments={momentPins}
        />

        <View style={styles.statsRow}>
          <StatCard
            label="移動距離"
            value={formatDistance(distanceKm)}
            unit="km"
          />
          <StatCard
            label="最高速度"
            value={formatSpeed(maxSpeedKmh)}
            unit="km/h"
          />
          <StatCard
            label="移動時間"
            value={formatElapsedTime(elapsedMs)}
          />
        </View>

        {moments.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              記録中の投稿（{moments.length}）
            </Text>
            <MomentList
              moments={moments}
              startedAt={trip?.startedAt}
              onDelete={removeMoment}
            />
          </View>
        ) : null}

        {story ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>ストーリー</Text>
            <Text style={styles.story}>{story}</Text>
          </View>
        ) : null}

        {tags.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>タグ</Text>
            <View style={styles.tagsRow}>
              {tags.map((tag) => (
                <Text key={tag} style={styles.tag}>
                  #{tag.replace(/^#+/, "")}
                </Text>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  centerText: {
    fontSize: 13,
    color: COLORS.label,
    textAlign: "center",
    lineHeight: 20,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  statsRow: {
    flexDirection: "row",
    gap: 8,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  story: {
    fontSize: 14,
    lineHeight: 22,
    color: COLORS.text,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tag: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.primary,
    backgroundColor: COLORS.gpsBadgeBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    overflow: "hidden",
  },
});

export default RecordingMapScreen;
