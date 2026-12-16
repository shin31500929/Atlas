import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from "@react-navigation/native-stack";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import Button from "../../components/Button";
import DestinationSetupMap from "./components/DestinationSetupMap";
import { COLORS, DEFAULT_TOKYO, MOCK_TRIP } from "./constants";
import { useCurrentLocation } from "./hooks/useCurrentLocation";
import { listTripRecords } from "./repository/tripRepository";
import {
  PLACE_SEARCH_AVAILABLE,
  describePlace,
  searchPlace,
} from "./repository/placeSearch";
import type { LatLng } from "./types";
import type RootStackParamList from "../../navigation/type";
import type TabParamList from "../../navigation/TabType";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Recording">,
  NativeStackScreenProps<RootStackParamList>
>;

/** 「前回の目的地」として出す候補 */
type RecentPlace = {
  key: string;
  label: string;
  coord: LatLng;
};

/** 候補チップは最大この数まで */
const MAX_RECENT_PLACES = 2;

/** だいたい同じ場所（約100m以内）なら同じ候補とみなす */
function isSamePlace(a: LatLng, b: LatLng): boolean {
  return (
    Math.abs(a.latitude - b.latitude) < 0.001 &&
    Math.abs(a.longitude - b.longitude) < 0.001
  );
}

/**
 * 記録タブ。開くとすぐ現在地の地図を出し、
 * 下のシートで目的地を選んでそのまま記録を始められる。
 * （以前の「記録履歴の一覧」と「目的地を設定」画面をまとめたもの）
 */
function RecordingTabScreen({ navigation }: Props) {
  const { location, loading, error, usingTokyoFallback } = useCurrentLocation();
  const [destination, setDestination] = useState<LatLng | null>(null);
  /** 地名の取得を待つ間に別の場所が選ばれたか見分けるため */
  const destinationRef = useRef<LatLng | null>(null);
  const [destinationLabel, setDestinationLabel] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<LatLng | null>(null);
  const [currentPlaceName, setCurrentPlaceName] = useState<string | null>(null);
  const [recentPlaces, setRecentPlaces] = useState<RecentPlace[]>([]);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);

  // 現在地の地名（「吉祥寺本町付近」）
  useEffect(() => {
    if (!location || usingTokyoFallback) {
      setCurrentPlaceName(null);
      return;
    }
    let active = true;
    describePlace(location).then((name) => {
      if (active) {
        setCurrentPlaceName(name);
      }
    });
    return () => {
      active = false;
    };
  }, [location, usingTokyoFallback]);

  // 前回までの目的地を候補として出す（タブを開くたびに取り直す）
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = async () => {
        const { trips } = await listTripRecords();
        const goals: LatLng[] = [];
        for (const trip of trips) {
          if (trip.id === MOCK_TRIP.id) {
            continue;
          }
          if (!goals.some((goal) => isSamePlace(goal, trip.goalLocation))) {
            goals.push(trip.goalLocation);
          }
          if (goals.length >= MAX_RECENT_PLACES) {
            break;
          }
        }
        const places = await Promise.all(
          goals.map(async (coord, index) => ({
            key: `${coord.latitude},${coord.longitude}`,
            label:
              (await describePlace(coord)) ??
              (index === 0 ? "前回の目的地" : "前々回の目的地"),
            coord,
          })),
        );
        if (active) {
          setRecentPlaces(places);
        }
      };
      load().catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const chooseDestination = (coord: LatLng | null, label: string | null) => {
    destinationRef.current = coord;
    setDestination(coord);
    setDestinationLabel(label);
    setSearchMessage(null);
  };

  const handleMapSelect = (coord: LatLng) => {
    chooseDestination(coord, null);
    describePlace(coord).then((name) => {
      // 待っている間に別の場所を選んでいたら上書きしない
      if (destinationRef.current === coord) {
        setDestinationLabel(name);
      }
    });
  };

  const handleSearch = async () => {
    const text = query.trim();
    if (!text) {
      return;
    }
    setSearching(true);
    setSearchMessage(null);
    const found = await searchPlace(text);
    setSearching(false);
    if (!found) {
      setSearchMessage("見つかりませんでした。地図をタップして選んでください。");
      return;
    }
    chooseDestination(found, text);
    setFocusTarget(found);
  };

  const handleRecent = (place: RecentPlace) => {
    chooseDestination(place.coord, place.label);
    setFocusTarget(place.coord);
  };

  const startRecording = (goal: LatLng | null) => {
    const startLocation = location ?? DEFAULT_TOKYO;
    // タブにも同じ名前 "Recording" があるので、親のスタックで記録画面を開く
    navigation
      .getParent<NativeStackNavigationProp<RootStackParamList>>()
      ?.navigate(
        "Recording",
        goal ? { destination: goal, startLocation } : { startLocation },
      );
    // 戻ってきたら次の記録のために選び直せるようにしておく
    chooseDestination(null, null);
    setQuery("");
  };

  const gpsLabel = loading
    ? "現在地を取得中..."
    : usingTokyoFallback
      ? "GPSなし・東京駅付近"
      : currentPlaceName
        ? `GPS良好・${currentPlaceName}付近`
        : "GPS良好";

  return (
    <View style={styles.container}>
      <View style={styles.mapArea}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={COLORS.primary} size="large" />
          </View>
        ) : (
          <DestinationSetupMap
            currentLocation={location}
            destination={destination}
            onSelectDestination={handleMapSelect}
            showDeviceUserLocation={!usingTokyoFallback}
            focusTarget={focusTarget}
          />
        )}

        <SafeAreaView
          edges={["top"]}
          style={styles.topOverlay}
          pointerEvents="box-none"
        >
          <View style={styles.chip}>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: loading
                    ? COLORS.border
                    : usingTokyoFallback
                      ? COLORS.gpsDenied
                      : COLORS.gpsActive,
                },
              ]}
            />
            <Text style={styles.chipText} numberOfLines={1}>
              {gpsLabel}
            </Text>
          </View>
        </SafeAreaView>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.sheet}
      >
        <View style={styles.grabber} />
        <Text style={styles.title}>どこへ向かいますか？</Text>

        {PLACE_SEARCH_AVAILABLE ? (
          <View style={styles.search}>
            <MaterialCommunityIcons
              name="magnify"
              size={18}
              color={COLORS.label}
            />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={handleSearch}
              placeholder="場所を検索、または地図をタップ"
              placeholderTextColor={COLORS.label}
              returnKeyType="search"
              style={styles.searchInput}
            />
            {searching ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : null}
          </View>
        ) : null}

        {destination ? (
          <View style={styles.selected}>
            <MaterialCommunityIcons
              name="map-marker"
              size={18}
              color={COLORS.stop}
            />
            <Text style={styles.selectedText} numberOfLines={1}>
              {destinationLabel ?? "地図で選んだ場所"}
            </Text>
            <Pressable
              onPress={() => chooseDestination(null, null)}
              hitSlop={8}
              accessibilityLabel="目的地を取り消す"
            >
              <MaterialCommunityIcons
                name="close-circle"
                size={18}
                color={COLORS.label}
              />
            </Pressable>
          </View>
        ) : recentPlaces.length > 0 ? (
          <View style={styles.recentRow}>
            {recentPlaces.map((place, index) => (
              <Pressable
                key={place.key}
                onPress={() => handleRecent(place)}
                style={styles.recentChip}
              >
                <Text style={styles.recentText} numberOfLines={1}>
                  {index === 0 && !place.label.startsWith("前")
                    ? `前回: ${place.label}`
                    : place.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={styles.hint}>
            {PLACE_SEARCH_AVAILABLE
              ? "地図をタップすると、そこに目的地のピンが立ちます"
              : "目的地のピンを立ててから記録を始めましょう"}
          </Text>
        )}

        {searchMessage ? (
          <Text style={styles.error}>{searchMessage}</Text>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : null}

        <Button
          text={destination ? "この目的地で記録を開始" : "目的地を設定して記録を開始"}
          iconName="map-marker-radius"
          onPress={() => startRecording(destination)}
          disabled={!destination}
          buttonColor={destination ? COLORS.primary : COLORS.border}
          textColor={COLORS.white}
          style={styles.startButton}
        />
        <Pressable
          onPress={() => startRecording(null)}
          disabled={loading}
          style={styles.ghostButton}
        >
          <Text style={styles.ghostText}>目的地なしで記録を始める</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  mapArea: {
    flex: 1,
    backgroundColor: COLORS.mapPlaceholder,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingTop: 8,
    flexDirection: "row",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: "80%",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  chipText: {
    fontSize: 12,
    color: COLORS.text,
  },
  sheet: {
    marginTop: -20,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#d3dbd7",
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.text,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#cbd6d1",
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 10,
  },
  selected: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FDECEC",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectedText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    fontWeight: "600",
  },
  recentRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  recentChip: {
    backgroundColor: "#E6F3F3",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: "100%",
  },
  recentText: {
    fontSize: 12,
    color: "#2d6566",
  },
  hint: {
    fontSize: 12,
    color: COLORS.label,
  },
  error: {
    fontSize: 12,
    color: COLORS.stop,
  },
  startButton: {
    width: "100%",
  },
  ghostButton: {
    alignItems: "center",
    paddingVertical: 4,
  },
  ghostText: {
    fontSize: 13,
    color: COLORS.primary,
  },
});

export default RecordingTabScreen;
