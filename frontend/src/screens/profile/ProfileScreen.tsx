import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type TabParamList from "../../navigation/TabType";
import type RootStackParamList from "../../navigation/type";
import Iconcomponent from "../../components/Icon";
import HeaderComponent from "../../components/Header";
import CardComponent from "../../components/Card";
import PostCard from "../../components/PostCard";
import ProfileTabs, { type ProfileTabKey } from "../../navigation/Profiletab";
import { usePostList } from "../../hooks/usePostList";
import { useAuth } from "../../auth/AuthContext";
import {
  listTripRecords,
  summarizeTrips,
  type TripStats,
} from "../recording/repository/tripRepository";
import { COLORS } from "../recording/constants";
import { formatDistance, formatSpeed } from "../recording/utils";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Profile">,
  NativeStackScreenProps<RootStackParamList>
>;

/** 画面幅が広いとき（タブレット・Web）に中身が横に伸びすぎないようにする */
const CONTENT_MAX_WIDTH = 560;

type StatCardProps = {
  label: string;
  value: string;
  unit: string;
};

function StatCard({ label, value, unit }: StatCardProps) {
  return (
    <CardComponent style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statUnit}>{unit}</Text>
    </CardComponent>
  );
}

function ProfileScreen({ navigation }: Props) {
  const [tab, setTab] = useState<ProfileTabKey>("Post");
  const [stats, setStats] = useState<TripStats | null>(null);

  const { user, logout } = useAuth();

  // 投稿タブは自分の投稿、いいねタブはいいね済みの投稿
  const {
    posts,
    loading,
    refreshing,
    loadingMore,
    error,
    reload,
    loadMore,
    toggleLike,
  } = usePostList(
    tab === "Like" ? { liked: true } : { mine: true },
  );

  const confirmLogout = () => {
    const message = "ログアウトしますか？";
    if (Platform.OS === "web") {
      if (window.confirm(message)) void logout();
      return;
    }
    Alert.alert(message, undefined, [
      { text: "キャンセル", style: "cancel" },
      { text: "ログアウト", style: "destructive", onPress: () => void logout() },
    ]);
  };

  const loadStats = useCallback(async () => {
    // サーバーに繋がらないときは端末のキャッシュから計算される
    const { trips } = await listTripRecords();
    setStats(summarizeTrips(trips));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadStats();
    }, [loadStats]),
  );

  // 画面に戻ったとき・タブを切り替えたときに投稿を読み直す
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const onRefresh = () => {
    void loadStats();
    void reload({ pullToRefresh: true });
  };

  const header = (
    <View style={styles.inner}>
      <View style={styles.iconWrap}>
        {/* 画像が無いときはLINE のような人型のデフォルトアイコン */}
        <Iconcomponent size={96} imageUri={user?.avatarUrl ?? undefined} />
        <Text style={styles.name}>{user?.name ?? ""}</Text>
        {user ? <Text style={styles.username}>@{user.username}</Text> : null}
      </View>

      <View style={styles.statsRow}>
        <StatCard
          label="総移動距離"
          value={stats ? formatDistance(stats.totalDistanceKm) : "-"}
          unit="km"
        />
        <StatCard
          label="最高速度"
          value={stats ? formatSpeed(stats.maxSpeedKmh) : "-"}
          unit="km/h"
        />
      </View>

      <ProfileTabs selected={tab} onChange={setTab} />

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );

  const emptyText =
    tab === "Like" ? "いいねした投稿はまだありません" : "まだ投稿がありません";

  return (
    <View style={styles.container}>
      <HeaderComponent
        title="プロフィール"
        iconName="logout"
        onIconPress={confirmLogout}
      />

      <FlatList
        data={loading ? [] : posts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.listContent}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.spacer} color={COLORS.primary} />
          ) : error ? null : (
            <Text style={styles.empty}>{emptyText}</Text>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.spacer} color={COLORS.primary} />
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.postRow}>
            <PostCard
              userId={item.author?.name ?? user?.name ?? ""}
              content={item.content}
              postedAt={new Date(item.createdAt)}
              postedImage={item.imagePath}
              likeCount={item.likeCount}
              liked={item.liked}
              trip={item.trip}
              onOpenTrip={
                item.trip?.recordId
                  ? () =>
                      navigation.navigate("RecordingMap", {
                        recordId: item.trip?.recordId ?? undefined,
                      })
                  : undefined
              }
              onLike={() => void toggleLike(item.id)}
            />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  listContent: {
    paddingBottom: 24,
  },
  inner: {
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: 16,
  },
  postRow: {
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center",
  },
  iconWrap: {
    alignItems: "center",
    marginTop: 8,
  },
  name: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
  },
  username: {
    marginTop: 2,
    fontSize: 13,
    color: COLORS.label,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 24,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  statLabel: {
    fontSize: 13,
    color: COLORS.label,
  },
  statValue: {
    fontSize: 30,
    fontWeight: "600",
    color: COLORS.text,
    marginVertical: 2,
  },
  statUnit: {
    fontSize: 13,
    color: COLORS.label,
  },
  empty: {
    fontSize: 13,
    color: COLORS.label,
    textAlign: "center",
    paddingVertical: 24,
  },
  error: {
    fontSize: 13,
    color: COLORS.stop,
    textAlign: "center",
    paddingVertical: 12,
  },
  spacer: {
    paddingVertical: 24,
  },
});

export default ProfileScreen;
