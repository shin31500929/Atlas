import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Avatar } from "react-native-paper";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Button from "../../components/Button";
import DeleteButton from "../../components/DeleteButton";
import { CalcDiffTime } from "../../components/PostCard";
import { API_URL, ApiError, getErrorMessage } from "../../api/client";
import {
  deletePost,
  getPost,
  likePost,
  unlikePost,
  type PostDetail,
} from "../../api/posts";
import {
  syncFavoritesFor,
  toggleFavorite,
  useFavoriteIds,
} from "../../state/favorites";
import type RootStackParamList from "../../navigation/type";
import { COLORS } from "../recording/constants";
import {
  formatDistance,
  formatElapsedTime,
  formatSpeed,
} from "../recording/utils";

type Props = NativeStackScreenProps<RootStackParamList, "PostDetail">;

/** 距離・最高速度・移動時間の1マス。狭い画面でもはみ出さないよう文字を縮める */
function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statUnit}>{unit ?? " "}</Text>
    </View>
  );
}

/** これより広い画面では、写真と本文を左右に並べる */
const SIDE_BY_SIDE_MIN_WIDTH = 900;

const toImageUri = (path: string | null) =>
  path ? (path.startsWith("http") ? path : `${API_URL}${path}`) : null;

/**
 * 投稿の詳細画面（issue #16）。GET /posts/:id（issue #27）で1件を取って表示する。
 *
 * - 写真・本文・投稿日時
 * - 移動記録から投稿されたものは、場所（記録のタイトル）・ストーリー・
 *   距離 / 最高速度 / 移動時間・タグと、地図つきの記録詳細へのボタン
 * - タグをタップすると、そのタグで検索する
 * - いいね
 * 広い画面（タブレット横・PC）では写真を左、内容を右に並べる。
 */
function PostDetailScreen({ route, navigation }: Props) {
  const { postId } = route.params;
  const { width } = useWindowDimensions();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const favoriteIds = useFavoriteIds();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setPost(await getPost(postId));
      void syncFavoritesFor([postId]);
    } catch (e) {
      if (e instanceof ApiError && e.kind === "notFound") {
        setNotFound(true);
      } else {
        setError(getErrorMessage(e));
      }
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleLike = async () => {
    if (!post) return;
    const before = post;
    setPost({
      ...before,
      liked: !before.liked,
      likeCount: Math.max(0, before.likeCount + (before.liked ? -1 : 1)),
    });
    try {
      const saved = before.liked
        ? await unlikePost(before.id)
        : await likePost(before.id);
      // いいねAPIは record を返さないので、詳細の分は残す
      setPost((current) => (current ? { ...current, ...saved } : current));
    } catch {
      setPost(before);
    }
  };

  /** 自分の投稿を消して前の画面に戻る（失敗したら確認画面にエラーを出す） */
  const removePost = async () => {
    if (!post) return;
    await deletePost(post.id);
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate("MainTabs", { screen: "Home" });
    }
  };

  const searchTag = (tag: string) => {
    navigation.navigate("MainTabs", {
      screen: "Search",
      params: { q: `#${tag}` },
    });
  };

  if (loading && !post) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  if (!post) {
    return (
      <View style={[styles.container, styles.center, styles.message]}>
        <Text style={styles.messageText}>
          {notFound ? "この投稿は見つかりませんでした" : error}
        </Text>
        {notFound ? null : (
          <Button
            text="再読み込み"
            onPress={() => void load()}
            buttonColor={COLORS.primary}
            textColor={COLORS.white}
          />
        )}
      </View>
    );
  }

  const sideBySide = width >= SIDE_BY_SIDE_MIN_WIDTH;
  const imageUri = toImageUri(post.imagePath);
  const trip = post.trip;
  const record = post.record;
  // 投稿時のタグと、記録に付いているタグをまとめる（大文字小文字違いは1つに）
  const tags = Array.from(
    new Map(
      [...(trip?.tags ?? []), ...(record?.tags ?? [])].map((tag) => [
        tag.toLowerCase(),
        tag,
      ]),
    ).values(),
  );
  const recordId = record?.id ?? trip?.recordId ?? null;

  const placeLabel = record?.title ? `・${record.title}` : "";

  const authorName = post.author?.name ?? "ゲスト";
  const avatarUri = toImageUri(post.author?.avatarUrl ?? null);
  const favorited = favoriteIds.has(post.id);

  const author = (
    <View style={styles.authorRow}>
      {avatarUri ? (
        <Avatar.Image size={36} source={{ uri: avatarUri }} />
      ) : (
        <Avatar.Icon
          size={36}
          icon="account"
          color={COLORS.white}
          style={{ backgroundColor: COLORS.primary }}
        />
      )}
      <View style={styles.authorText}>
        <Text style={styles.authorName}>{authorName}</Text>
        <Text style={styles.date}>
          {CalcDiffTime(new Date(post.createdAt))}
          {placeLabel}
        </Text>
      </View>
    </View>
  );

  const photo = imageUri ? (
    <Image
      source={{ uri: imageUri }}
      style={styles.image}
      resizeMode="cover"
      accessibilityLabel="投稿の写真"
    />
  ) : null;

  const info = (
    <View style={styles.info}>
      {/* いいね・地図（画面遷移図の ♡ 💬 ▽ の段。コメントはまだ無い） */}
      <View style={styles.actionRow}>
        <Pressable
          onPress={() => void toggleLike()}
          accessibilityRole="button"
          accessibilityLabel={post.liked ? "いいねを取り消す" : "いいね"}
          hitSlop={8}
        >
          <Ionicons
            name={post.liked ? "heart" : "heart-outline"}
            size={26}
            color={post.liked ? COLORS.stop : COLORS.text}
          />
        </Pressable>
        {recordId ? (
          <Pressable
            onPress={() =>
              navigation.navigate("RecordingMap", { recordId: recordId })
            }
            accessibilityRole="button"
            accessibilityLabel="地図で移動を見る"
            hitSlop={8}
          >
            <Ionicons name="map-outline" size={25} color={COLORS.text} />
          </Pressable>
        ) : null}
        <View style={styles.spacer} />
        <Pressable
          onPress={() => void toggleFavorite(post.id)}
          accessibilityRole="button"
          accessibilityLabel={favorited ? "保存を取り消す" : "保存する"}
          hitSlop={8}
        >
          <Ionicons
            name={favorited ? "bookmark" : "bookmark-outline"}
            size={24}
            color={COLORS.text}
          />
        </Pressable>
        {post.isMine ? (
          <DeleteButton
            onConfirm={removePost}
            size={23}
            color={COLORS.text}
          />
        ) : null}
      </View>

      <Text style={styles.likes}>いいね！{post.likeCount}件</Text>

      {post.content ? (
        <Text style={styles.content}>
          <Text style={styles.contentAuthor}>{authorName} </Text>
          {post.content}
        </Text>
      ) : null}

      {tags.length > 0 ? (
        <Text style={styles.tags}>
          {tags.map((tag, index) => (
            <Text
              key={tag}
              onPress={() => searchTag(tag)}
              accessibilityRole="link"
              style={styles.tag}
            >
              {index > 0 ? " " : ""}#{tag}
            </Text>
          ))}
        </Text>
      ) : null}

      {/* 移動記録から投稿されたものだけ（画面遷移図の「記録の確認」と同じ並び） */}
      {trip ? (
        <View style={styles.stats}>
          <Stat
            label="移動距離"
            value={formatDistance(trip.distanceKm)}
            unit="km"
          />
          <Stat
            label="最高速度"
            value={formatSpeed(trip.maxSpeedKmh)}
            unit="km/h"
          />
          <Stat label="移動時間" value={formatElapsedTime(trip.elapsedMs)} />
        </View>
      ) : null}

      {record?.story ? (
        <View style={styles.storyBox}>
          <Text style={styles.storyLabel}>ストーリー</Text>
          <Text style={styles.story}>{record.story}</Text>
        </View>
      ) : null}

      {recordId ? (
        <Text
          style={styles.mapLink}
          onPress={() =>
            navigation.navigate("RecordingMap", { recordId: recordId })
          }
          accessibilityRole="link"
        >
          地図で移動を見る ›
        </Text>
      ) : null}
    </View>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.scrollContent,
        { paddingHorizontal: width >= 600 ? 24 : 16 },
        sideBySide && imageUri ? styles.scrollContentWide : null,
      ]}
    >
      {sideBySide && imageUri ? (
        <View style={styles.bodyWide}>
          <View style={styles.half}>{photo}</View>
          <View style={[styles.half, styles.column]}>
            {author}
            {info}
          </View>
        </View>
      ) : (
        <View style={styles.column}>
          {author}
          {photo}
          {info}
        </View>
      )}
    </ScrollView>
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
  message: {
    gap: 16,
    padding: 24,
  },
  messageText: {
    fontSize: 14,
    color: COLORS.label,
    textAlign: "center",
  },
  scrollContent: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingVertical: 16,
  },
  scrollContentWide: {
    maxWidth: 1100,
  },
  column: {
    gap: 12,
  },
  bodyWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 32,
  },
  half: {
    flex: 1,
  },
  image: {
    width: "100%",
    aspectRatio: 4 / 3,
    borderRadius: 16,
    backgroundColor: COLORS.mapPlaceholder,
  },
  info: {
    gap: 10,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  spacer: {
    flex: 1,
  },
  likes: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
  },
  contentAuthor: {
    fontWeight: "700",
  },
  tag: {
    color: COLORS.primary,
    fontWeight: "600",
  },
  mapLink: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.primary,
    paddingVertical: 4,
  },
  authorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  authorText: {
    gap: 2,
  },
  authorName: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  date: {
    fontSize: 12,
    color: COLORS.label,
  },
  content: {
    fontSize: 15,
    lineHeight: 23,
    color: COLORS.text,
  },
  storyBox: {
    gap: 6,
    padding: 14,
    borderRadius: 12,
    backgroundColor: "#F1F4F2",
  },
  storyLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.label,
  },
  story: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.text,
  },
  stats: {
    flexDirection: "row",
    gap: 10,
  },
  stat: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 2,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.label,
  },
  statValue: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
    fontVariant: ["tabular-nums"],
  },
  statUnit: {
    fontSize: 11,
    color: COLORS.label,
  },
  tags: {
    fontSize: 14,
    lineHeight: 21,
  },
});

export default PostDetailScreen;
