import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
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
import { useProfileFeed } from "../../hooks/useProfileFeed";
import ProfileMomentCard from "../../components/ProfileMomentCard";
import { profileFeedItemKey, type ProfileFeedItem } from "../../api/posts";
import { useAuth } from "../../auth/AuthContext";
import ThemeSettingModal from "../../components/ThemeSettingModal";
import { useAppTheme } from "../../theme/ThemeContext";
import { toggleFavorite, useFavoriteIds } from "../../state/favorites";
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
  const { colors } = useAppTheme();
  const muted = { color: colors.textMuted };

  return (
    <CardComponent style={[styles.statCard, { borderColor: colors.border }]}>
      <Text style={[styles.statLabel, muted]}>{label}</Text>
      <Text
        style={[styles.statValue, { color: colors.onSurface }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={[styles.statUnit, muted]}>{unit}</Text>
    </CardComponent>
  );
}

function ProfileScreen({ navigation }: Props) {
  const [tab, setTab] = useState<ProfileTabKey>("Post");
  const [stats, setStats] = useState<TripStats | null>(null);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const { colors } = useAppTheme();

  const { user, logout } = useAuth();

  // 投稿タブ: 自分の投稿に、タイムラインに出さない記録中の投稿も混ぜて出す
  const feed = useProfileFeed();
  // いいね・保存済みタブ
  const postList = usePostList({
    liked: tab === "Like" ? true : undefined,
    favorites: tab === "Saved",
  });
  const isPostTab = tab === "Post";
  const active = isPostTab ? feed : postList;
  const { loading, refreshing, loadingMore, error, loadMore } = active;
  const reload = active.reload;
  const items: ProfileFeedItem[] = isPostTab
    ? feed.items
    : postList.posts.map((post) => ({ type: "post" as const, post }));
  const toggleLike = isPostTab ? feed.toggleLike : postList.toggleLike;
  const removeItem = (entry: ProfileFeedItem) =>
    isPostTab || entry.type !== "post"
      ? feed.removeItem(entry)
      : postList.removePost(entry.post.id);
  const favoriteIds = useFavoriteIds();

  const confirmLogout = () => {
    const message = "ログアウトしますか？";
    if (Platform.OS === "web") {
      if (window.confirm(message)) void logout();
      return;
    }
    Alert.alert(message, undefined, [
      { text: "キャンセル", style: "cancel" },
      {
        text: "ログアウト",
        style: "destructive",
        onPress: () => void logout(),
      },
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
        <Text style={[styles.name, { color: colors.onSurface }]}>
          {user?.name ?? ""}
        </Text>
        {user ? (
          <Text style={[styles.username, { color: colors.textMuted }]}>
            @{user.username}
          </Text>
        ) : null}
        <Pressable
          onPress={confirmLogout}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.logout}
        >
          <Text style={[styles.logoutText, { color: colors.textMuted }]}>
            ログアウト
          </Text>
        </Pressable>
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
    tab === "Like"
      ? "いいねした投稿はまだありません"
      : tab === "Saved"
        ? "保存した投稿はまだありません（投稿の🔖で保存できます）"
        : "まだ投稿がありません";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <HeaderComponent
        title="プロフィール"
        iconName="theme-light-dark"
        onIconPress={() => setThemeModalOpen(true)}
      />
      <ThemeSettingModal
        visible={themeModalOpen}
        onDismiss={() => setThemeModalOpen(false)}
      />

      <FlatList
        data={loading ? [] : items}
        keyExtractor={profileFeedItemKey}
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
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              {emptyText}
            </Text>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.spacer} color={COLORS.primary} />
          ) : null
        }
        renderItem={({ item: entry }) => {
          if (entry.type === "moment") {
            const { moment } = entry;
            return (
              <View style={styles.postRow}>
                <ProfileMomentCard
                  moment={moment}
                  onOpenRecord={() =>
                    navigation.navigate("RecordingMap", {
                      recordId: moment.recordId,
                    })
                  }
                  onDelete={() => removeItem(entry)}
                />
              </View>
            );
          }
          const item = entry.post;
          return (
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
                onPress={() =>
                  navigation.navigate("PostDetail", { postId: item.id })
                }
                onLike={() => void toggleLike(item.id)}
                favorited={favoriteIds.has(item.id)}
                onFavorite={() => void toggleFavorite(item.id)}
                onDelete={item.isMine ? () => removeItem(entry) : undefined}
              />
            </View>
          );
        }}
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
  logout: {
    marginTop: 8,
  },
  logoutText: {
    fontSize: 12,
    textDecorationLine: "underline",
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
