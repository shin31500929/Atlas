import { useCallback } from "react";
import {
  View,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Text,
  RefreshControl,
  Pressable,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import PostCard from "../../components/PostCard";
import { usePostList } from "../../hooks/usePostList";
import { useAppTheme } from "../../theme/ThemeContext";
import { toggleFavorite, useFavoriteIds } from "../../state/favorites";
import type RootStackParamList from "../../navigation/type";
import type TabParamList from "../../navigation/TabType";

/** 広い画面（タブレット・Web）でカードが横に伸びすぎないようにする */
const CONTENT_MAX_WIDTH = 600;

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Home">,
  NativeStackScreenProps<RootStackParamList>
>;

function HomeScreen({ navigation }: Props) {
  const {
    posts,
    loading,
    refreshing,
    loadingMore,
    error,
    reload,
    loadMore,
    toggleLike,
    removePost,
  } = usePostList();
  const { colors } = useAppTheme();
  const favoriteIds = useFavoriteIds();
  // カードを浮かせるため、下地はカードより少し沈んだ色にする（ライト/ダーク対応）
  const background = { backgroundColor: colors.canvas };

  // 画面に戻ってくるたびに先頭から読み直す（投稿直後に反映させるため）
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  if (loading && posts.length === 0) {
    return (
      <View style={[styles.container, background, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, background]}>
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void reload({ pullToRefresh: true })}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          error ? (
            <Text style={[styles.error, { color: colors.error }]}>{error}</Text>
          ) : null
        }
        ListEmptyComponent={
          error ? null : (
            <View style={styles.emptyBox}>
              <View
                style={[styles.emptyIcon, { backgroundColor: colors.tint }]}
              >
                <MaterialCommunityIcons
                  name="map-search-outline"
                  size={36}
                  color={colors.primary}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
                まだ投稿がありません
              </Text>
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                移動を記録して、旅の思い出を投稿してみましょう
              </Text>
              <Pressable
                onPress={() => navigation.navigate("Recording")}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.emptyButton,
                  { backgroundColor: colors.primary },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text
                  style={[styles.emptyButtonText, { color: colors.onPrimary }]}
                >
                  記録をはじめる
                </Text>
              </Pressable>
            </View>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footer} color={colors.primary} />
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <PostCard
              userId={item.author?.name ?? "ゲスト"}
              authorUsername={item.author?.username}
              avatarUrl={item.author?.avatarUrl}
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
              onDelete={item.isMine ? () => removePost(item.id) : undefined}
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
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingTop: 6,
    paddingBottom: 24,
  },
  row: {
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center",
  },
  emptyBox: {
    alignItems: "center",
    paddingHorizontal: 32,
    paddingTop: 72,
    gap: 10,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },
  emptyButton: {
    marginTop: 10,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 24,
  },
  emptyButtonText: {
    fontSize: 14,
    fontWeight: "700",
  },
  error: {
    fontSize: 13,
    textAlign: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  footer: {
    paddingVertical: 16,
  },
});

export default HomeScreen;
