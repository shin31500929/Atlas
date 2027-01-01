import { useCallback, useState } from "react";
import type { MomentDraft } from "../components/MomentComposer";
import { addPendingMoment } from "../offline/gpsLogStore";
import { syncGpsLogs } from "../offline/gpsLogSync";
import { persistMomentMedia } from "../offline/momentMedia";
import type { LatLng, MomentPin } from "../types";

/**
 * 記録中の「投稿」。
 * まず端末（GPS ログと同じ置き場）にためて、ネットがあればそのまま送る。
 * 圏外でも投稿でき、つながったら GPS ログと一緒にサーバーへ送られる。
 */
export function useMomentPosting(options: {
  logId: string | null;
  online: boolean;
  /** 投稿した時点の現在地（まだ取れていなければ undefined） */
  getCurrentLocation: () => LatLng | undefined;
}) {
  const { logId, online, getCurrentLocation } = options;
  /** この記録で投稿したもの（地図のピン用） */
  const [posted, setPosted] = useState<MomentPin[]>([]);
  const [count, setCount] = useState(0);

  const postMoment = useCallback(
    async (draft: MomentDraft) => {
      if (!logId) {
        throw new Error("記録の準備ができていません");
      }
      const clientId = `m-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const location = getCurrentLocation();
      const mediaUri = draft.media
        ? await persistMomentMedia(
            draft.media.uri,
            clientId,
            draft.media.mediaType,
          )
        : null;

      await addPendingMoment(logId, {
        clientId,
        comment: draft.comment,
        mediaUri,
        mediaType: draft.media?.mediaType ?? null,
        mimeType: draft.media?.mimeType ?? null,
        fileName: draft.media?.fileName ?? null,
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        recordedAt: new Date().toISOString(),
      });

      setCount((value) => value + 1);
      if (location) {
        setPosted((current) => [
          ...current,
          { key: clientId, comment: draft.comment, ...location },
        ]);
      }

      if (online) {
        void syncGpsLogs();
      }
    },
    [logId, online, getCurrentLocation],
  );

  return { postMoment, posted, count, ready: logId !== null };
}
