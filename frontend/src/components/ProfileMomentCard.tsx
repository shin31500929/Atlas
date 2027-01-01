import { Pressable, StyleSheet, Text, View } from "react-native";
import { momentMediaUrl } from "../api/records";
import type { ProfileMoment } from "../api/posts";
import { useAppTheme } from "../theme/ThemeContext";
import MomentMediaView from "../screens/recording/components/MomentMediaView";
import { CalcDiffTime } from "./PostCard";
import DeleteButton from "./DeleteButton";

type Props = {
  moment: ProfileMoment;
  /** 元の移動記録（地図つき）を開く */
  onOpenRecord?: () => void;
  /** 渡すと🗑ボタンを出し、確認のあと呼ぶ（失敗したら throw） */
  onDelete?: () => Promise<void>;
};

/**
 * プロフィールに出す、記録中の投稿（写真・動画・コメント）。
 * タイムラインには出さないので、自分のプロフィールでだけ見られる。
 */
function ProfileMomentCard({ moment, onOpenRecord, onDelete }: Props) {
  const { colors } = useAppTheme();
  const title = moment.recordTitle.trim() || "移動記録";

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.surfaceVariant },
      ]}
    >
      <View style={styles.metaRow}>
        <Text
          style={[
            styles.badge,
            { color: colors.primary, borderColor: colors.primary },
          ]}
        >
          📍 記録中の投稿
        </Text>
        <View style={styles.metaRight}>
          <Text style={[styles.time, { color: colors.textMuted }]}>
            {CalcDiffTime(new Date(moment.recordedAt))}
          </Text>
          {onDelete ? (
            <DeleteButton
              onConfirm={onDelete}
              size={18}
              message="記録の地図からも消えます。削除すると元に戻せません。"
            />
          ) : null}
        </View>
      </View>

      {moment.mediaPath && moment.mediaType ? (
        <MomentMediaView
          uri={momentMediaUrl(moment.mediaPath)}
          mediaType={moment.mediaType}
        />
      ) : null}

      {moment.comment ? (
        <Text style={[styles.comment, { color: colors.onSurface }]}>
          {moment.comment}
        </Text>
      ) : null}

      <Pressable
        onPress={onOpenRecord}
        disabled={!onOpenRecord}
        hitSlop={6}
        accessibilityRole="link"
      >
        <Text
          style={[styles.record, { color: colors.primary }]}
          numberOfLines={1}
        >
          {title} の記録を見る ›
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 8,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  badge: {
    fontSize: 11,
    fontWeight: "600",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: "hidden",
  },
  metaRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  time: {
    fontSize: 11,
  },
  comment: {
    fontSize: 13,
    lineHeight: 20,
  },
  record: {
    fontSize: 12,
    fontWeight: "600",
  },
});

export default ProfileMomentCard;
