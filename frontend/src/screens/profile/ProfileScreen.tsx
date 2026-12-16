import { useCallback, useMemo, useState } from "react";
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
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import Iconcomponent from "../../components/Icon";
import HeaderComponent from "../../components/Header";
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
import { MOCK_TRIP } from "../recording/constants";
import type { AppTheme } from "../../theme/theme";
import { formatDistance, formatSpeed } from "../recording/utils";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Profile">,
  NativeStackScreenProps<RootStackParamList>
>;

/** 画面幅が広いとき（タブレット・Web）に中身が横に伸びすぎないようにする */
const CONTENT_MAX_WIDTH = 560;

type ProfileStats = TripStats & { count: number };

type StatItemProps = {
  label: string;
  value: string;
  unit: string;
  styles: ReturnType<typeof makeStyles>;
};

function StatItem({ label, value, unit, styles }: StatItemProps) {
  return (
    <View style={styles.statItem}>
      <View style={styles.statValueRow}>
        <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        <Text style={styles.statUnit}>{unit}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ProfileScreen({ navigation }: Props) {
  const [tab, setTab] = useState<ProfileTabKey>("Post");
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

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
    // 端末に入っている見本の記録は数えない
    const own = trips.filter((trip) => trip.id !== MOCK_TRIP.id);
    setStats({ ...summarizeTrips(own), count: own.length });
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
      <View style={styles.profileCard}>
        <View style={styles.identityRow}>
          {/* 画像が無いときはLINE のような人型のデフォルトアイコン */}
          <Iconcomponent
            size={72}
            imageUri={user?.avatarUrl ?? undefined}
            backgroundColor={colors.surfaceVariant}
            style={styles.avatar}
          />
          <View style={styles.identityText}>
            <Text style={styles.name} numberOfLines={1}>
              {user?.name ?? ""}
            </Text>
            {user ? (
              <Text style={styles.username} numberOfLines={1}>
                @{user.username}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={confirmLogout}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="ログアウト"
            style={({ pressed }) => [styles.logout, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons
              name="logout"
              size={14}
              color={colors.textMuted}
            />
            <Text style={styles.logoutText}>ログアウト</Text>
          </Pressable>
        </View>

        <View style={styles.statsRow}>
          <StatItem
            label="記録"
            value={stats ? String(stats.count) : "-"}
            unit="回"
            styles={styles}
          />
          <View style={styles.statDivider} />
          <StatItem
            label="総移動距離"
            value={stats ? formatDistance(stats.totalDistanceKm) : "-"}
            unit="km"
            styles={styles}
          />
          <View style={styles.statDivider} />
          <StatItem
            label="最高速度"
            value={stats ? formatSpeed(stats.maxSpeedKmh) : "-"}
            unit="km/h"
            styles={styles}
          />
        </View>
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
    <View style={styles.container}>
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
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.spacer} color={colors.primary} />
          ) : error ? null : (
            <Text style={styles.empty}>{emptyText}</Text>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.spacer} color={colors.primary} />
          ) : null
        }
        renderItem={({ item: entry }) => {
          if (entry.type === "moment") {
            const { moment } = entry;
            return (
              <View style={[styles.postRow, styles.momentRow]}>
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
                authorUsername={item.author?.username ?? user?.username}
                avatarUrl={item.author?.avatarUrl ?? user?.avatarUrl}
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

const makeStyles = (colors: AppTheme["colors"]) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.canvas,
    },
    listContent: {
      paddingBottom: 24,
    },
    inner: {
      width: "100%",
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: "center",
      paddingHorizontal: 12,
      gap: 12,
      marginBottom: 6,
    },
    postRow: {
      width: "100%",
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: "center",
    },
    momentRow: {
      paddingHorizontal: 12,
      paddingVertical: 2,
    },
    profileCard: {
      backgroundColor: colors.card,
      borderRadius: 20,
      padding: 16,
      gap: 16,
    },
    identityRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
    },
    avatar: {
      borderWidth: 3,
      borderColor: colors.primaryContainer,
    },
    identityText: {
      flex: 1,
      gap: 2,
    },
    name: {
      fontSize: 20,
      fontWeight: "800",
      color: colors.onSurface,
    },
    username: {
      fontSize: 13,
      color: colors.textMuted,
    },
    logout: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    logoutText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    pressed: {
      opacity: 0.6,
    },
    statsRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.tint,
      borderRadius: 14,
      paddingVertical: 12,
    },
    statItem: {
      flex: 1,
      alignItems: "center",
      paddingHorizontal: 4,
    },
    statDivider: {
      width: StyleSheet.hairlineWidth,
      alignSelf: "stretch",
      backgroundColor: colors.border,
    },
    statValueRow: {
      flexDirection: "row",
      alignItems: "baseline",
      gap: 2,
    },
    statValue: {
      fontSize: 22,
      fontWeight: "800",
      color: colors.onSurface,
    },
    statUnit: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.textMuted,
    },
    statLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    empty: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: "center",
      paddingVertical: 24,
    },
    error: {
      fontSize: 13,
      color: colors.error,
      textAlign: "center",
      paddingVertical: 12,
    },
    spacer: {
      paddingVertical: 24,
    },
  });

export default ProfileScreen;
