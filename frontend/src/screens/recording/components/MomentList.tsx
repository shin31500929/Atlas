import { StyleSheet, Text, View } from "react-native";
import { COLORS } from "../constants";
import type { MomentItem } from "../types";
import MomentMediaView from "./MomentMediaView";
import DeleteButton from "../../../components/DeleteButton";

type Props = {
  moments: MomentItem[];
  /** 記録の開始時刻。あれば「開始から◯分」も出す */
  startedAt?: string;
  /** 渡すと自分の投稿に🗑ボタンを出し、確認のあと呼ぶ（失敗したら throw） */
  onDelete?: (moment: MomentItem) => Promise<void>;
};

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatOffset(iso: string, startedAt?: string): string | null {
  if (!startedAt) {
    return null;
  }
  const diff = Date.parse(iso) - Date.parse(startedAt);
  if (!Number.isFinite(diff) || diff < 0) {
    return null;
  }
  const minutes = Math.floor(diff / 60_000);
  return minutes < 60
    ? `開始から${minutes}分`
    : `開始から${Math.floor(minutes / 60)}時間${minutes % 60}分`;
}

/**
 * 記録中の投稿（写真・動画・コメント）を、移動ログの時間順に並べる。
 * 地図上のピン（📍番号）と番号をそろえている。
 */
function MomentList({ moments, startedAt, onDelete }: Props) {
  if (moments.length === 0) {
    return null;
  }

  return (
    <View style={styles.list}>
      {moments.map((moment, index) => {
        const offset = formatOffset(moment.recordedAt, startedAt);
        return (
          <View key={moment.key} style={styles.item}>
            <View style={styles.timeline}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{index + 1}</Text>
              </View>
              {index < moments.length - 1 ? <View style={styles.line} /> : null}
            </View>
            <View style={styles.body}>
              <View style={styles.metaRow}>
                <Text style={styles.time}>{formatClock(moment.recordedAt)}</Text>
                {offset ? <Text style={styles.offset}>{offset}</Text> : null}
                {moment.pending ? (
                  <Text style={styles.pending}>未送信</Text>
                ) : null}
                {onDelete && moment.isMine ? (
                  <View style={styles.delete}>
                    <DeleteButton
                      onConfirm={() => onDelete(moment)}
                      size={18}
                      color={COLORS.label}
                    />
                  </View>
                ) : null}
              </View>
              {moment.mediaUri && moment.mediaType ? (
                <MomentMediaView
                  uri={moment.mediaUri}
                  mediaType={moment.mediaType}
                />
              ) : null}
              {moment.comment ? (
                <Text style={styles.comment}>{moment.comment}</Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 0,
  },
  item: {
    flexDirection: "row",
    gap: 12,
  },
  timeline: {
    alignItems: "center",
    width: 24,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: "700",
  },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: COLORS.border,
    marginVertical: 2,
  },
  body: {
    flex: 1,
    gap: 8,
    paddingBottom: 20,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 24,
  },
  time: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
  },
  offset: {
    fontSize: 12,
    color: COLORS.label,
  },
  pending: {
    fontSize: 11,
    color: "#E65100",
    backgroundColor: "#FFF3E0",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: "hidden",
  },
  delete: {
    marginLeft: "auto",
  },
  comment: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.text,
  },
});

export default MomentList;
