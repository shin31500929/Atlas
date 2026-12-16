import { useEffect, useState } from "react";
import { getRecordMoments, momentMediaUrl } from "../../../api/records";
import {
  findUnsentMomentsForRecord,
  isLocalId,
  subscribeGpsLogs,
} from "../offline/gpsLogStore";
import type { MomentItem } from "../types";

/**
 * 記録の詳細で出す「記録中の投稿」を集める。
 * サーバーにある分と、まだ端末にあって送っていない分を合わせて時間順に並べる。
 */
export function useRecordMoments(recordId: string | undefined) {
  const [moments, setMoments] = useState<MomentItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!recordId) {
      setMoments([]);
      return;
    }
    let active = true;

    const load = async () => {
      const [server, unsent] = await Promise.all([
        isLocalId(recordId)
          ? Promise.resolve([])
          : getRecordMoments(recordId).catch((error) => {
              console.warn("[moments] サーバーから取れませんでした", error);
              return [];
            }),
        findUnsentMomentsForRecord(recordId).catch(() => []),
      ]);
      if (!active) {
        return;
      }

      const sentIds = new Set(server.map((moment) => moment.clientId));
      const items: MomentItem[] = [
        ...server.map((moment) => ({
          key: `s-${moment.id}`,
          comment: moment.comment,
          mediaUri: moment.mediaPath ? momentMediaUrl(moment.mediaPath) : null,
          mediaType: moment.mediaType,
          recordedAt: moment.recordedAt,
          latitude: moment.latitude,
          longitude: moment.longitude,
          pending: false,
        })),
        ...unsent
          .filter((moment) => !sentIds.has(moment.clientId))
          .map((moment) => ({
            key: `l-${moment.clientId}`,
            comment: moment.comment,
            mediaUri: moment.mediaUri,
            mediaType: moment.mediaType,
            recordedAt: moment.recordedAt,
            latitude: moment.latitude,
            longitude: moment.longitude,
            pending: true,
          })),
      ].sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

      setMoments(items);
      setLoading(false);
    };

    setLoading(true);
    void load();
    // 未送信の分が送られたら読み直す（「未送信」の表示を消すため）
    const unsubscribe = subscribeGpsLogs(() => void load());

    return () => {
      active = false;
      unsubscribe();
    };
  }, [recordId]);

  return { moments, loading };
}
