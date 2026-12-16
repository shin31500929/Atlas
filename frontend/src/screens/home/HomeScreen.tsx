import { useCallback } from "react";
import {
  View,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Text,
  RefreshControl,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import PostCard from "../../components/PostCard";
import { COLORS } from "../recording/constants";
import { usePostList } from "../../hooks/usePostList";
import { useAppTheme } from "../../theme/ThemeContext";
import { toggleFavorite, useFavoriteIds } from "../../state/favorites";
import type RootStackParamList from "../../navigation/type";
import type TabParamList from "../../navigation/TabType";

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
  // 背景はテーマ（ライト/ダーク）に合わせる
  const background = { backgroundColor: colors.background };

  // 画面に戻ってくるたびに先頭から読み直す（投稿直後に反映させるため）
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  if (loading && posts.length === 0) {
    return (
      <View style={[styles.container, background, styles.center]}>
        <ActivityIndicator color={COLORS.primary} />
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
            tintColor={COLORS.primary}
          />
        }
        ListHeaderComponent={
          error ? <Text style={styles.error}>{error}</Text> : null
        }
        ListEmptyComponent={
          error ? null : <Text style={styles.empty}>まだ投稿がありません</Text>
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footer} color={COLORS.primary} />
          ) : null
        }
        renderItem={({ item }) => (
          <PostCard
            userId={item.author?.name ?? "ゲスト"}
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
  center: {
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingTop: 12,
    paddingBottom: 24,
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
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  footer: {
    paddingVertical: 16,
  },
});

export default HomeScreen;
