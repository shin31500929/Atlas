import { useCallback, useMemo, useState } from "react";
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
import { MOCK_TRIP } from "./constants";
import { listTripRecords } from "./repository/tripRepository";
import type { TripRecord } from "./types";
import type RootStackParamList from "../../navigation/type";
import type TabParamList from "../../navigation/TabType";
import { useAppTheme } from "../../theme/ThemeContext";
import type { AppTheme } from "../../theme/theme";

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
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function StatTile({
  icon,
  value,
  label,
  styles,
  color,
}: {
  icon: IconName;
  value: string;
  label: string;
  styles: ReturnType<typeof makeStyles>;
  color: string;
}) {
  return (
    <View style={styles.tile}>
      <MaterialCommunityIcons name={icon} size={18} color={color} />
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function RecordingTabScreen({ navigation }: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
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
  const weekKm = summary.week.reduce((sum, day) => sum + day.distanceKm, 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.titleRow}>
        <Text style={styles.monthLabel}>{summary.month}月の移動</Text>
        {!loading && !fromServer ? (
          <View style={styles.offlineBadge}>
            <MaterialCommunityIcons
              name="cloud-off-outline"
              size={13}
              color={colors.error}
            />
            <Text style={styles.offlineText}>オフライン表示</Text>
          </View>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <>
          {summary.count === 0 ? (
            <Text style={styles.headlineEmpty}>今月はまだ記録がありません</Text>
          ) : (
            <View style={styles.headlineRow}>
              <Text style={styles.headlineValue}>
                {summary.distanceKm.toFixed(1)}
              </Text>
              <Text style={styles.headlineUnit}>km 移動しました</Text>
            </View>
          )}

          <View style={styles.tiles}>
            <StatTile
              icon="flag-checkered"
              value={`${summary.count}`}
              label="回の記録"
              styles={styles}
              color={colors.primary}
            />
            <StatTile
              icon="clock-outline"
              value={formatHours(summary.elapsedMs)}
              label="移動時間"
              styles={styles}
              color={colors.primary}
            />
            <StatTile
              icon="speedometer"
              value={`${Math.round(summary.maxSpeedKmh)}`}
              label="最高 km/h"
              styles={styles}
              color={colors.primary}
            />
          </View>

          <View style={styles.chart}>
            <View style={styles.chartHeader}>
              <Text style={styles.chartTitle}>この1週間</Text>
              <Text style={styles.chartTotal}>合計 {weekKm.toFixed(1)} km</Text>
            </View>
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
                            ? Math.max(6, (day.distanceKm / maxBarKm) * 88)
                            : 4,
                      },
                    ]}
                  />
                  <Text style={[styles.dayLabel, day.isToday && styles.today]}>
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
                color={colors.onPrimary}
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

const makeStyles = (colors: AppTheme["colors"]) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.canvas,
    },
    content: {
      width: "100%",
      maxWidth: 600,
      alignSelf: "center",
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
      fontWeight: "600",
      color: colors.textMuted,
    },
    offlineBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    offlineText: {
      fontSize: 12,
      color: colors.error,
    },
    loading: {
      height: 260,
      alignItems: "center",
      justifyContent: "center",
    },
    headlineRow: {
      flexDirection: "row",
      alignItems: "baseline",
      gap: 6,
      marginTop: 2,
      marginBottom: 16,
    },
    headlineValue: {
      fontSize: 40,
      fontWeight: "800",
      color: colors.onSurface,
      letterSpacing: -0.5,
    },
    headlineUnit: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.onSurface,
    },
    headlineEmpty: {
      fontSize: 22,
      fontWeight: "700",
      color: colors.onSurface,
      marginTop: 4,
      marginBottom: 16,
    },
    tiles: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 10,
    },
    tile: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: 16,
      paddingVertical: 12,
      paddingHorizontal: 12,
      gap: 2,
    },
    tileValue: {
      fontSize: 22,
      fontWeight: "700",
      color: colors.onSurface,
      marginTop: 4,
    },
    tileLabel: {
      fontSize: 11,
      color: colors.textMuted,
    },
    chart: {
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 14,
    },
    chartHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "baseline",
    },
    chartTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.onSurface,
    },
    chartTotal: {
      fontSize: 12,
      color: colors.textMuted,
    },
    bars: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 10,
      marginTop: 10,
    },
    barColumn: {
      flex: 1,
      alignItems: "center",
      justifyContent: "flex-end",
    },
    barValue: {
      fontSize: 9,
      color: colors.textMuted,
      marginBottom: 2,
      height: 12,
    },
    bar: {
      width: "100%",
      maxWidth: 28,
      backgroundColor: colors.primaryContainer,
      borderRadius: 6,
    },
    barToday: {
      backgroundColor: colors.primary,
    },
    dayLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 6,
    },
    today: {
      color: colors.primary,
      fontWeight: "700",
    },
    startArea: {
      alignItems: "center",
      marginTop: 28,
    },
    ringOuter: {
      padding: 12,
      borderRadius: 999,
      backgroundColor: colors.tint,
    },
    ringInner: {
      padding: 12,
      borderRadius: 999,
      backgroundColor: colors.primaryContainer,
    },
    startButton: {
      width: 150,
      height: 150,
      borderRadius: 75,
      backgroundColor: colors.primary,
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
      color: colors.onPrimary,
      marginTop: 4,
    },
    startSub: {
      fontSize: 11,
      color: colors.onPrimary,
      opacity: 0.85,
    },
  });

export default RecordingTabScreen;
