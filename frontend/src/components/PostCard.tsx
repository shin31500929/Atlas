import {
  Image,
  ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useAppTheme } from "../theme/ThemeContext";
import DeleteButton from "./DeleteButton";
import { API_URL } from "../api/client";
import type { PostTrip } from "../api/posts";
import {
  formatDistance,
  formatElapsedTime,
  formatSpeed,
} from "../screens/recording/utils";

/**
 * 投稿した時刻を「たった今 / 5分前 / 3時間前 / 12月13日」の形にする。
 * 年が違うときだけ年も付ける。
 */
export function CalcDiffTime(postedAt: Date) {
  const now = new Date();
  const diffMs = now.getTime() - postedAt.getTime();
  const diffMm = Math.floor(diffMs / (1000 * 60));
  const diffHh = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffHh >= 24) {
    const sameYear = postedAt.getFullYear() === now.getFullYear();
    return postedAt.toLocaleDateString("ja-JP", {
      ...(sameYear ? {} : { year: "numeric" as const }),
      month: "long",
      day: "numeric",
    });
  }
  if (diffHh >= 1) {
    return `${diffHh}時間前`;
  }
  if (diffMm >= 1) {
    return `${diffMm}分前`;
  }
  return "たった今";
}

/** サーバーの相対パスなら API の URL を前に付ける */
function toUri(path: string) {
  return path.startsWith("http") ? path : `${API_URL}${path}`;
}

type Props = {
  userId: string;
  content: string;
  postedAt: Date;
  iconImage?: ImageSourcePropType;
  postedImage?: string | null;
  likeCount: number;
  liked: boolean;
  onLike: () => void;
  /** 投稿者の @ユーザー名（あれば名前の横に出す） */
  authorUsername?: string | null;
  /** 投稿者のアイコン画像（無ければ名前の頭文字を出す） */
  avatarUrl?: string | null;
  /** 移動記録から投稿されたものだけ入る */
  trip?: PostTrip | null;
  /** 移動記録の詳細を開く。記録が辿れる投稿だけ渡される */
  onOpenTrip?: () => void;
  /** カード全体をタップしたとき（投稿の詳細を開く） */
  onPress?: () => void;
  /** お気に入り（🔖 保存済み）か。onFavorite を渡したときだけ🔖ボタンを出す */
  favorited?: boolean;
  onFavorite?: () => void;
  /** 自分の投稿だけ渡す。渡すと🗑ボタンを出し、確認のあと呼ぶ（失敗したら throw） */
  onDelete?: () => Promise<void>;
};

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function TripStat({ icon, text }: { icon: IconName; text: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.tripStat}>
      <MaterialCommunityIcons name={icon} size={15} color={colors.primary} />
      <Text style={[styles.tripStatText, { color: colors.onSurface }]}>
        {text}
      </Text>
    </View>
  );
}

/**
 * タイムライン・検索・プロフィールに並べる投稿カード。
 * 上から「投稿者 → 本文 → 写真 → 移動の記録 → いいね・保存」の順に出す。
 */
const PostCard = (props: Props) => {
  const { colors } = useAppTheme();
  const imageUri = props.postedImage ? toUri(props.postedImage) : null;
  const avatarSource: ImageSourcePropType | null = props.iconImage
    ? props.iconImage
    : props.avatarUrl
      ? { uri: toUri(props.avatarUrl) }
      : null;
  const initial = props.userId.trim().slice(0, 1) || "?";

  return (
    <Pressable
      onPress={props.onPress}
      disabled={!props.onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.surfaceVariant },
        pressed && { opacity: 0.92 },
      ]}
    >
      <View style={styles.headerRow}>
        {avatarSource ? (
          <Image source={avatarSource} style={styles.avatar} />
        ) : (
          <View
            style={[
              styles.avatar,
              styles.avatarFallback,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <Text
              style={[styles.avatarText, { color: colors.onPrimaryContainer }]}
            >
              {initial}
            </Text>
          </View>
        )}
        <View style={styles.headerText}>
          <Text
            style={[styles.name, { color: colors.onSurface }]}
            numberOfLines={1}
          >
            {props.userId}
          </Text>
          <Text
            style={[styles.meta, { color: colors.textMuted }]}
            numberOfLines={1}
          >
            {props.authorUsername ? `@${props.authorUsername} · ` : ""}
            {CalcDiffTime(props.postedAt)}
          </Text>
        </View>
      </View>

      {props.content ? (
        <Text style={[styles.content, { color: colors.onSurface }]}>
          {props.content}
        </Text>
      ) : null}

      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={[styles.image, { backgroundColor: colors.surfaceVariant }]}
          resizeMode="cover"
        />
      ) : null}

      {/* 移動記録から投稿されたものは、距離・最高速度・移動時間を出す。
          記録が辿れる場合はタップで詳細（地図つき）へ */}
      {props.trip ? (
        <Pressable
          onPress={props.onOpenTrip}
          disabled={!props.onOpenTrip}
          accessibilityRole={props.onOpenTrip ? "link" : undefined}
          style={({ pressed }) => [
            styles.tripBox,
            { backgroundColor: colors.tint },
            props.onOpenTrip && pressed ? { opacity: 0.75 } : null,
          ]}
        >
          <View style={styles.tripStatsRow}>
            <TripStat
              icon="map-marker-distance"
              text={`${formatDistance(props.trip.distanceKm)} km`}
            />
            <TripStat
              icon="speedometer"
              text={`最高 ${formatSpeed(props.trip.maxSpeedKmh)} km/h`}
            />
            <TripStat
              icon="clock-outline"
              text={formatElapsedTime(props.trip.elapsedMs)}
            />
          </View>
          {props.trip.tags && props.trip.tags.length > 0 ? (
            <View style={styles.tagRow}>
              {props.trip.tags.map((tag) => (
                <Text
                  key={tag}
                  style={[
                    styles.tag,
                    { color: colors.primary, backgroundColor: colors.card },
                  ]}
                  numberOfLines={1}
                >
                  #{tag}
                </Text>
              ))}
            </View>
          ) : null}
          {props.onOpenTrip ? (
            <View style={styles.tripLinkRow}>
              <MaterialCommunityIcons
                name="map-outline"
                size={14}
                color={colors.primary}
              />
              <Text style={[styles.tripLink, { color: colors.primary }]}>
                移動の詳細を見る
              </Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={16}
                color={colors.primary}
              />
            </View>
          ) : null}
        </Pressable>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={props.onLike}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={props.liked ? "いいねを取り消す" : "いいね"}
          accessibilityState={{ selected: props.liked }}
          style={({ pressed }) => [
            styles.actionButton,
            pressed && styles.actionPressed,
          ]}
        >
          <MaterialCommunityIcons
            name={props.liked ? "heart" : "heart-outline"}
            size={20}
            color={props.liked ? colors.like : colors.textMuted}
          />
          <Text
            style={[
              styles.actionText,
              { color: props.liked ? colors.like : colors.textMuted },
            ]}
          >
            {props.likeCount}
          </Text>
        </Pressable>

        <View style={styles.actionsSpacer} />

        {props.onFavorite ? (
          <Pressable
            onPress={props.onFavorite}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              props.favorited ? "保存済みから外す" : "保存する"
            }
            accessibilityState={{ selected: !!props.favorited }}
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.actionPressed,
            ]}
          >
            <MaterialCommunityIcons
              name={props.favorited ? "bookmark" : "bookmark-outline"}
              size={20}
              color={props.favorited ? colors.primary : colors.textMuted}
            />
          </Pressable>
        ) : null}
        {props.onDelete ? (
          <View style={styles.deleteSlot}>
            <DeleteButton onConfirm={props.onDelete} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
};

const AVATAR_SIZE = 40;

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 12,
    marginVertical: 6,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 16,
    fontWeight: "700",
  },
  headerText: {
    flex: 1,
    gap: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: "700",
  },
  meta: {
    fontSize: 12,
  },
  content: {
    fontSize: 15,
    lineHeight: 22,
  },
  image: {
    width: "100%",
    aspectRatio: 4 / 3,
    borderRadius: 12,
  },
  tripBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  tripStatsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 4,
  },
  tripStat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  tripStatText: {
    fontSize: 13,
    fontWeight: "600",
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tag: {
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: "hidden",
  },
  tripLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  tripLink: {
    fontSize: 12,
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: -6,
  },
  actionsSpacer: {
    flex: 1,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 16,
    minHeight: 36,
  },
  deleteSlot: {
    paddingHorizontal: 6,
  },
  actionPressed: {
    opacity: 0.6,
  },
  actionText: {
    fontSize: 13,
    fontWeight: "600",
  },
});

export default PostCard;
