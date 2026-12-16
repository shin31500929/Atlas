export type LatLng = {
  latitude: number;
  longitude: number;
};

export type GeoPoint = LatLng & {
  timestamp: number;
};

export type RecordingStats = {
  elapsedMs: number;
  distanceKm: number;
  currentSpeedKmh: number;
  maxSpeedKmh: number;
};

export type RecordingStatus = "recording" | "paused" | "stopped";

export type GpsStatus = "idle" | "acquiring" | "active" | "denied";

export type RecordingSession = RecordingStats & {
  route: GeoPoint[];
  story?: string;
  tags?: string[];
  status: RecordingStatus;
  /** 記録開始時の現在地 */
  startLocation?: LatLng;
  /** 目的地として設定したゴール */
  goalLocation?: LatLng;
  /** ISO 8601 */
  startedAt?: string;
  /** ISO 8601 */
  endedAt?: string;
};

/** 端末ローカルに保存する移動記録 */
export type TripRecord = {
  id: string;
  startLocation: LatLng;
  goalLocation: LatLng;
  startedAt: string;
  endedAt: string;
  distanceKm: number;
  maxSpeedKmh: number;
  elapsedMs?: number;
  route?: GeoPoint[];
  story?: string;
  tags?: string[];
};

/** 記録中の投稿（写真・動画・コメント）を画面に出すときの形 */
export type MomentItem = {
  key: string;
  comment: string;
  /** 表示に使う URI（サーバーの URL か、端末のファイル） */
  mediaUri: string | null;
  mediaType: "image" | "video" | null;
  /** ISO 8601 */
  recordedAt: string;
  latitude: number | null;
  longitude: number | null;
  /** まだ端末にあってサーバーに送っていない */
  pending: boolean;
  /** 自分の記録の投稿か（削除ボタンを出す） */
  isMine: boolean;
  /** サーバーにある投稿の ID（未送信なら null） */
  serverId: string | null;
  /** 端末で振った ID（未送信の投稿を消すのに使う） */
  clientId: string | null;
};

/** 地図に立てる投稿のピン */
export type MomentPin = LatLng & {
  key: string;
  comment: string;
  /** ピンの見出し（無ければ「投稿 n」） */
  label?: string;
};
