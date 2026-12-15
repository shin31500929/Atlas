import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Avatar, Chip } from "react-native-paper";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Button from "../../components/Button";
import { API_URL, ApiError, getErrorMessage } from "../../api/client";
import {
  getPost,
  likePost,
  unlikePost,
  type PostDetail,
} from "../../api/posts";
import type RootStackParamList from "../../navigation/type";
import { COLORS } from "../recording/constants";
import {
  formatDateTime,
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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setPost(await getPost(postId));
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

  const info = (
    <View style={styles.info}>
      <View style={styles.authorRow}>
        <Avatar.Icon
          size={40}
          icon="account"
          color={COLORS.white}
          style={{ backgroundColor: COLORS.primary }}
        />
        <View style={styles.authorText}>
          <Text style={styles.authorName}>user</Text>
          <Text style={styles.date}>{formatDateTime(post.createdAt)}</Text>
        </View>
      </View>

      {record?.title ? (
        <Text style={styles.place}>📍 {record.title}</Text>
      ) : null}

      {post.content ? <Text style={styles.content}>{post.content}</Text> : null}

      {record?.story ? (
        <View style={styles.storyBox}>
          <Text style={styles.storyLabel}>ストーリー</Text>
          <Text style={styles.story}>{record.story}</Text>
        </View>
      ) : null}

      {trip ? (
        <View style={styles.stats}>
          <Stat
            label="距離"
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

      {tags.length > 0 ? (
        <View style={styles.tags}>
          {tags.map((tag) => (
            <Chip
              key={tag}
              compact
              onPress={() => searchTag(tag)}
              style={styles.tagChip}
              textStyle={styles.tagText}
            >
              #{tag}
            </Chip>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Button
          text={`${post.liked ? "♥" : "♡"} ${post.likeCount}`}
          onPress={() => void toggleLike()}
          buttonColor={post.liked ? COLORS.gpsBadgeBg : COLORS.white}
          textColor={post.liked ? COLORS.primary : COLORS.text}
          borderColor={COLORS.border}
        />
        {recordId ? (
          <Button
            text="地図で移動を見る"
            iconName="map-marker-path"
            onPress={() =>
              navigation.navigate("RecordingMap", { recordId: recordId })
            }
            buttonColor={COLORS.primary}
            textColor={COLORS.white}
          />
        ) : null}
      </View>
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
      <View style={[styles.body, sideBySide && styles.bodyWide]}>
        {imageUri ? (
          <View style={sideBySide ? styles.half : undefined}>
            <Image
              source={{ uri: imageUri }}
              style={styles.image}
              resizeMode="cover"
              accessibilityLabel="投稿の写真"
            />
          </View>
        ) : null}
        <View style={sideBySide && imageUri ? styles.half : styles.full}>
          {info}
        </View>
      </View>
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
  body: {
    gap: 16,
  },
  bodyWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 32,
  },
  half: {
    flex: 1,
  },
  full: {
    width: "100%",
  },
  image: {
    width: "100%",
    aspectRatio: 4 / 3,
    borderRadius: 16,
    backgroundColor: COLORS.mapPlaceholder,
  },
  info: {
    gap: 16,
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
  place: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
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
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tagChip: {
    backgroundColor: COLORS.gpsBadgeBg,
  },
  tagText: {
    color: COLORS.primary,
    fontSize: 13,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
});

export default PostDetailScreen;
