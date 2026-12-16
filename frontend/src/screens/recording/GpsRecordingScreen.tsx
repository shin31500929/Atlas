import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Header from "../../components/Header";
import type RootStackParamList from "../../navigation/type";
import GpsStatusBadge from "./components/GpsStatusBadge";
import Button from "../../components/Button";
import LiveRecordingMap from "./components/LiveRecordingMap";
import MomentComposer from "./components/MomentComposer";
import RecordingControls from "./components/RecordingControls";
import StatCard from "./components/StatCard";
import { COLORS } from "./constants";
import {
  useRecordingSession,
  type OfflineMapStatus,
} from "./hooks/useRecordingSession";
import { useMomentPosting } from "./hooks/useMomentPosting";
import { formatDistance, formatElapsedTime, formatSpeed } from "./utils";

type Props = NativeStackScreenProps<RootStackParamList, "Recording">;

function offlineMapLabel(status: OfflineMapStatus): string | null {
  switch (status.state) {
    case "downloading":
      return `オフライン用の地図を保存中… ${status.progress.done}/${status.progress.total}`;
    case "ready":
      return "オフライン用の地図を保存しました";
    case "failed":
      return "オフライン用の地図を保存できませんでした";
    case "skipped":
      return status.reason === "オフライン"
        ? "オフラインのため地図を保存できませんでした（保存済みの地図を使います）"
        : null;
    default:
      return null;
  }
}

/**
 * 実際の GPS で移動ログをとる記録画面。
 * ネットが無くても記録を続け、座標は端末にためておく。
 * つながったら自動でサーバーの記録に書き足される。
 */
function GpsRecordingScreen({ navigation, route }: Props) {
  const destination = route.params?.destination;
  const startLocation = route.params?.startLocation;

  const {
    stats,
    route: points,
    gpsStatus,
    isPaused,
    online,
    recordId,
    logId,
    unsentCount,
    backgroundEnabled,
    offlineMap,
    pause,
    resume,
    stop,
  } = useRecordingSession({ destination, startLocation });

  const [finishing, setFinishing] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);

  // 投稿の位置は、最後に取れた GPS の点（まだ無ければ出発地）
  const getCurrentLocation = useCallback(() => {
    const last = points[points.length - 1];
    return last
      ? { latitude: last.latitude, longitude: last.longitude }
      : startLocation;
  }, [points, startLocation]);

  const moments = useMomentPosting({ logId, online, getCurrentLocation });

  const handleStop = async () => {
    if (finishing) {
      return;
    }
    setFinishing(true);
    try {
      const result = await stop();
      navigation.replace("Confirm", {
        session: result.session,
        recordId: result.recordId,
        logId: result.logId,
      });
    } catch (error) {
      console.error("[recording] 記録の終了に失敗", error);
      setFinishing(false);
    }
  };

  const mapLabel = offlineMapLabel(offlineMap);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <Header title="記録中" />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.badges}>
          <GpsStatusBadge status={gpsStatus} />
          <View
            style={[
              styles.networkBadge,
              online ? styles.networkOnline : styles.networkOffline,
            ]}
          >
            <Text
              style={[
                styles.networkText,
                !online ? styles.networkOfflineText : null,
              ]}
            >
              {online ? "オンライン" : "オフライン（端末に記録中）"}
            </Text>
          </View>
        </View>

        {gpsStatus === "denied" ? (
          <Text style={styles.warning}>
            位置情報の許可がないため記録できません。設定アプリから許可してください。
          </Text>
        ) : null}

        {gpsStatus === "active" || gpsStatus === "acquiring" ? (
          backgroundEnabled ? (
            <Text style={styles.backgroundText}>
              画面をロックしても記録を続けます
            </Text>
          ) : gpsStatus === "active" ? (
            <Pressable onPress={() => void Linking.openSettings()}>
              <Text style={styles.backgroundWarning}>
                画面ロック中は記録が止まります。位置情報を「常に」にすると続けて記録できます（タップで設定を開く）
              </Text>
            </Pressable>
          ) : null
        ) : null}

        <LiveRecordingMap
          route={points}
          startLocation={startLocation}
          goalLocation={destination}
          offline={!online}
          moments={moments.posted}
        />

        {moments.count > 0 ? (
          <Text style={styles.momentCount}>
            この記録に {moments.count} 件投稿しました
          </Text>
        ) : null}

        <Text style={styles.syncText}>
          {unsentCount > 0
            ? `未送信 ${unsentCount} 地点（ネットにつながったら自動で送ります）`
            : recordId
              ? "GPSログはサーバーに保存済みです"
              : online
                ? "サーバーに記録を作成中…"
                : "ネットにつながったらサーバーに記録を作ります"}
        </Text>
        {mapLabel ? <Text style={styles.mapText}>{mapLabel}</Text> : null}

        <View style={styles.elapsedSection}>
          <Text style={styles.elapsedTime}>
            {formatElapsedTime(stats.elapsedMs)}
          </Text>
          <Text style={styles.elapsedLabel}>経過時間</Text>
        </View>

        <View style={styles.statsRow}>
          <StatCard
            label="現在の速度"
            value={formatSpeed(stats.currentSpeedKmh)}
            unit="km/h"
          />
          <StatCard
            label="移動距離"
            value={formatDistance(stats.distanceKm)}
            unit="km"
          />
          <StatCard
            label="最高速度"
            value={formatSpeed(stats.maxSpeedKmh)}
            unit="km/h"
          />
        </View>

        {finishing ? (
          <View style={styles.finishing}>
            <ActivityIndicator color={COLORS.primary} />
            <Text style={styles.finishingText}>記録を保存中…</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.controls}>
        <View style={styles.postRow}>
          <Button
            text="投稿"
            iconName="camera-plus"
            onPress={() => setComposerOpen(true)}
            disabled={!moments.ready || finishing}
            buttonColor={COLORS.white}
            textColor={COLORS.primary}
            borderColor={COLORS.primary}
            style={styles.postButton}
          />
        </View>
        <RecordingControls
          isPaused={isPaused}
          onPause={pause}
          onResume={resume}
          onStop={handleStop}
        />
      </View>

      <MomentComposer
        visible={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSubmit={moments.postMoment}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 12,
  },
  badges: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  networkBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  networkOnline: {
    backgroundColor: COLORS.gpsBadgeBg,
  },
  networkOffline: {
    backgroundColor: "#FFF3E0",
  },
  networkText: {
    fontSize: 13,
    color: COLORS.text,
  },
  networkOfflineText: {
    color: "#E65100",
    fontWeight: "600",
  },
  warning: {
    fontSize: 13,
    color: COLORS.stop,
    textAlign: "center",
  },
  backgroundText: {
    fontSize: 12,
    color: COLORS.primary,
    textAlign: "center",
  },
  backgroundWarning: {
    fontSize: 12,
    color: "#E65100",
    textAlign: "center",
    textDecorationLine: "underline",
  },
  syncText: {
    fontSize: 12,
    color: COLORS.label,
    textAlign: "center",
  },
  mapText: {
    fontSize: 12,
    color: COLORS.label,
    textAlign: "center",
  },
  elapsedSection: {
    alignItems: "center",
    marginTop: 4,
  },
  elapsedTime: {
    fontSize: 44,
    fontWeight: "700",
    color: COLORS.text,
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
  },
  elapsedLabel: {
    fontSize: 13,
    color: COLORS.label,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: "row",
    gap: 8,
  },
  finishing: {
    alignItems: "center",
    gap: 8,
  },
  finishingText: {
    fontSize: 13,
    color: COLORS.label,
  },
  controls: {
    paddingBottom: 24,
    paddingTop: 8,
    gap: 12,
  },
  postRow: {
    paddingHorizontal: 20,
  },
  postButton: {
    width: "100%",
  },
  momentCount: {
    fontSize: 12,
    color: COLORS.primary,
    textAlign: "center",
  },
});

export default GpsRecordingScreen;
