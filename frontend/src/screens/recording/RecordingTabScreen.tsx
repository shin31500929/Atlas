import { useCallback, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { COLORS, MOCK_TRIP } from "./constants";
import { listTripRecords } from "./repository/tripRepository";
import type { TripRecord } from "./types";
import type RootStackParamList from "../../navigation/type";
import type TabParamList from "../../navigation/TabType";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Recording">,
  NativeStackScreenProps<RootStackParamList>
>;

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

type DayBar = {
  key: string;
  label: string;
  distanceKm: number;
  isToday: boolean;
};

type Summary = {
  month: number;
  distanceKm: number;
  count: number;
  elapsedMs: number;
  maxSpeedKmh: number;
  week: DayBar[];
};

function finite(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? value : 0;
}

/** 記録の所要時間。elapsedMs が無ければ開始〜終了の差で出す */
function tripElapsedMs(trip: TripRecord): number {
  if (trip.elapsedMs !== undefined && Number.isFinite(trip.elapsedMs)) {
    return trip.elapsedMs;
  }
  const diff = Date.parse(trip.endedAt) - Date.parse(trip.startedAt);
  return Number.isFinite(diff) && diff > 0 ? diff : 0;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** 今月の合計と、直近7日間の日ごとの距離を出す（端末の時刻で区切る） */
function summarizeMonth(trips: TripRecord[], now = new Date()): Summary {
  const week: DayBar[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    week.push({
      key: dayKey(day),
      label: WEEKDAYS[day.getDay()],
      distanceKm: 0,
      isToday: i === 0,
    });
  }

  const summary: Summary = {
    month: now.getMonth() + 1,
    distanceKm: 0,
    count: 0,
    elapsedMs: 0,
    maxSpeedKmh: 0,
    week,
  };

  for (const trip of trips) {
    const started = new Date(trip.startedAt);
    if (Number.isNaN(started.getTime())) {
      continue;
    }
    const distanceKm = finite(trip.distanceKm);

    const bar = week.find((day) => day.key === dayKey(started));
    if (bar) {
      bar.distanceKm += distanceKm;
    }

    if (
      started.getFullYear() === now.getFullYear() &&
      started.getMonth() === now.getMonth()
    ) {
      summary.distanceKm += distanceKm;
      summary.count += 1;
      summary.elapsedMs += tripElapsedMs(trip);
      summary.maxSpeedKmh = Math.max(
        summary.maxSpeedKmh,
        finite(trip.maxSpeedKmh),
      );
    }
  }

  return summary;
}

function formatHours(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) {
    return `${minutes}分`;
  }
  const hours = minutes / 60;
  return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
}

/**
 * 記録タブ。今月どれだけ移動したかをまとめて見せ、
 * 大きな「記録を開始」ボタンから目的地の設定へ進む。
 * 個々の記録はタイムライン・検索・プロフィールの投稿から開く。
 */
function RecordingTabScreen({ navigation }: Props) {
  const [summary, setSummary] = useState<Summary>(() => summarizeMonth([]));
  const [loading, setLoading] = useState(true);
  const [fromServer, setFromServer] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = async () => {
        try {
          const result = await listTripRecords();
          if (active) {
            setSummary(
              summarizeMonth(
                result.trips.filter((trip) => trip.id !== MOCK_TRIP.id),
              ),
            );
            setFromServer(result.fromServer);
          }
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      };
      load().catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const maxBarKm = Math.max(...summary.week.map((day) => day.distanceKm), 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.titleRow}>
        <Text style={styles.monthLabel}>{summary.month}月の移動</Text>
        {!loading && !fromServer ? (
          <Text style={styles.offlineBadge}>オフライン表示</Text>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <>
          <Text style={styles.headline}>
            {summary.count === 0
              ? "今月はまだ記録がありません"
              : `${summary.distanceKm.toFixed(1)} km 移動しました`}
          </Text>

          <View style={styles.tiles}>
            <View style={styles.tile}>
              <Text style={styles.tileValue}>{summary.count}</Text>
              <Text style={styles.tileLabel}>回の記録</Text>
            </View>
            <View style={styles.tile}>
              <Text style={styles.tileValue}>
                {formatHours(summary.elapsedMs)}
              </Text>
              <Text style={styles.tileLabel}>移動時間</Text>
            </View>
            <View style={styles.tile}>
              <Text style={styles.tileValue}>
                {Math.round(summary.maxSpeedKmh)}
              </Text>
              <Text style={styles.tileLabel}>最高 km/h</Text>
            </View>
          </View>

          <View style={styles.chart}>
            <Text style={styles.chartTitle}>この1週間（km）</Text>
            <View style={styles.bars}>
              {summary.week.map((day) => (
                <View key={day.key} style={styles.barColumn}>
                  <Text style={styles.barValue}>
                    {day.distanceKm > 0 ? day.distanceKm.toFixed(1) : ""}
                  </Text>
                  <View
                    style={[
                      styles.bar,
                      day.isToday ? styles.barToday : null,
                      {
                        height:
                          maxBarKm > 0 && day.distanceKm > 0
                            ? Math.max(4, (day.distanceKm / maxBarKm) * 72)
                            : 2,
                      },
                    ]}
                  />
                  <Text
                    style={[styles.dayLabel, day.isToday && styles.today]}
                  >
                    {day.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </>
      )}

      <View style={styles.startArea}>
        <View style={styles.ringOuter}>
          <View style={styles.ringInner}>
            <Pressable
              onPress={() => navigation.navigate("DestinationSetup")}
              style={({ pressed }) => [
                styles.startButton,
                pressed && styles.startButtonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="記録を開始"
            >
              <MaterialCommunityIcons
                name="map-marker-radius"
                size={28}
                color={COLORS.white}
              />
              <Text style={styles.startText}>記録を開始</Text>
              <Text style={styles.startSub}>目的地を設定</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const TILE_BG = "#F2F7F6";

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthLabel: {
    fontSize: 13,
    color: COLORS.label,
  },
  offlineBadge: {
    fontSize: 12,
    color: COLORS.stop,
  },
  loading: {
    height: 260,
    alignItems: "center",
    justifyContent: "center",
  },
  headline: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.text,
    marginTop: 4,
    marginBottom: 16,
  },
  tiles: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  tile: {
    flex: 1,
    backgroundColor: TILE_BG,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  tileValue: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.primary,
  },
  tileLabel: {
    fontSize: 11,
    color: COLORS.label,
    marginTop: 2,
  },
  chart: {
    backgroundColor: TILE_BG,
    borderRadius: 14,
    padding: 12,
  },
  chartTitle: {
    fontSize: 12,
    color: COLORS.label,
  },
  bars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  barValue: {
    fontSize: 9,
    color: COLORS.label,
    marginBottom: 2,
    height: 12,
  },
  bar: {
    width: "100%",
    backgroundColor: "#9ccfcf",
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barToday: {
    backgroundColor: COLORS.primary,
  },
  dayLabel: {
    fontSize: 10,
    color: COLORS.label,
    marginTop: 4,
  },
  today: {
    color: COLORS.primary,
    fontWeight: "700",
  },
  startArea: {
    alignItems: "center",
    marginTop: 28,
  },
  ringOuter: {
    padding: 12,
    borderRadius: 999,
    backgroundColor: "#F0F8F8",
  },
  ringInner: {
    padding: 12,
    borderRadius: 999,
    backgroundColor: "#DCEFEF",
  },
  startButton: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  startButtonPressed: {
    opacity: 0.85,
  },
  startText: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.white,
    marginTop: 4,
  },
  startSub: {
    fontSize: 11,
    color: COLORS.white,
    opacity: 0.85,
  },
});

export default RecordingTabScreen;
