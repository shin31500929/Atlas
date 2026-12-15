import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { loadToken } from "../auth/tokenStorage";

/**
 * バックエンドAPIを呼ぶための共通窓口（issue #24）。
 *
 * 画面からは直接 axios を使わず、src/api/*.ts の関数経由でこの apiClient を使う。
 *   Screen → src/api/xxx.ts → apiClient → Backend
 *
 * ここでまとめていること:
 *   - ベースURL（EXPO_PUBLIC_API_URL。無ければ http://localhost:3000）
 *   - タイムアウト
 *   - 共通ヘッダー
 *   - 認証トークンの付与（リクエスト interceptor）
 *   - エラーの共通化（レスポンス interceptor で ApiError に変換）
 */

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://localhost:3000";

export const API_TIMEOUT_MS = 10000;

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: API_TIMEOUT_MS,
  // Content-Type は付けない。JSON / FormData に合わせて axios が自動で決める
  headers: { Accept: "application/json" },
});

// ---------------------------------------------------------------------------
// 認証トークン
// ---------------------------------------------------------------------------

/**
 * undefined はまだ端末の保存先を読んでいない状態。
 * 画面を出さずに動くバックグラウンドの GPS 同期などでも Bearer が付くよう、
 * 最初のリクエストのときに保存先（tokenStorage）から読み込む。
 */
let authToken: string | null | undefined = undefined;

/** ログイン後に呼ぶ（ログアウト時は null）。以降のリクエストに Authorization: Bearer が付く */
export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken() {
  return authToken ?? null;
}

type UnauthorizedHandler = (error: ApiError) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * 401 が返ってきたときの処理を登録する（ログイン画面に戻す等）。
 * src/auth/AuthContext.tsx が登録している。
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if (authToken === undefined) {
    authToken = await loadToken().catch(() => null);
  }
  if (authToken && !config.headers.has("Authorization")) {
    config.headers.set("Authorization", `Bearer ${authToken}`);
  }
  return config;
});

// ---------------------------------------------------------------------------
// 共通エラー処理
// ---------------------------------------------------------------------------

export type ApiErrorKind =
  | "badRequest" // 400
  | "unauthorized" // 401
  | "forbidden" // 403
  | "notFound" // 404
  | "server" // 5xx
  | "network" // サーバーに届かない
  | "timeout" // タイムアウト
  | "unknown";

const DEFAULT_MESSAGES: Record<ApiErrorKind, string> = {
  badRequest: "入力内容を確認してください",
  unauthorized: "ログインが必要です",
  forbidden: "この操作を行う権限がありません",
  notFound: "データが見つかりませんでした",
  server: "サーバーでエラーが発生しました。時間をおいて再度お試しください",
  network: "通信できませんでした。ネットワーク接続を確認してください",
  timeout: "通信がタイムアウトしました。時間をおいて再度お試しください",
  unknown: "予期しないエラーが発生しました",
};

/** apiClient が投げるエラーはすべてこの形にそろえる */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP ステータス。通信自体に失敗したときは null */
  readonly status: number | null;
  /** サーバーが返したメッセージ（あれば） */
  readonly serverMessage: string | null;

  constructor(
    kind: ApiErrorKind,
    status: number | null,
    serverMessage: string | null,
    options?: { cause?: unknown },
  ) {
    super(DEFAULT_MESSAGES[kind], options);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

function kindFromStatus(status: number): ApiErrorKind {
  if (status === 400 || status === 422) return "badRequest";
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "notFound";
  if (status >= 500) return "server";
  return "unknown";
}

/** NestJS のエラーレスポンス { message: string | string[] } からメッセージを拾う */
function readServerMessage(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const message = (data as { message?: unknown }).message;
  if (typeof message === "string") return message;
  if (Array.isArray(message)) return message.map(String).join("\n");
  return null;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError;

    if (axiosError.response) {
      const { status, data } = axiosError.response;
      return new ApiError(kindFromStatus(status), status, readServerMessage(data), {
        cause: error,
      });
    }

    if (
      axiosError.code === AxiosError.ECONNABORTED ||
      axiosError.code === AxiosError.ETIMEDOUT
    ) {
      return new ApiError("timeout", null, null, { cause: error });
    }

    // レスポンスが無い = サーバーに届いていない
    return new ApiError("network", null, null, { cause: error });
  }

  return new ApiError("unknown", null, null, { cause: error });
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = toApiError(error);

    if (__DEV__) {
      const config = axios.isAxiosError(error) ? error.config : undefined;
      console.warn(
        `[api] ${config?.method?.toUpperCase() ?? ""} ${config?.url ?? ""} → ${apiError.kind}`,
        apiError.status ?? "",
        apiError.serverMessage ?? "",
      );
    }

    if (apiError.kind === "unauthorized" && unauthorizedHandler) {
      unauthorizedHandler(apiError);
    }

    return Promise.reject(apiError);
  },
);

/** 画面に出すエラーメッセージを取り出す（catch した値をそのまま渡せばいい） */
export function getErrorMessage(error: unknown): string {
  return toApiError(error).message;
}
