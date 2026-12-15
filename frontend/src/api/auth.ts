import { apiClient, ApiError, toApiError } from "./client";

/** ログイン中のユーザー（backend/src/users/users.service.ts の User と対応） */
export type User = {
  id: string;
  email: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  /** ISO 8601 */
  createdAt: string;
};

/** 投稿の作者として見えるユーザー情報 */
export type PublicUser = Pick<User, "id" | "username" | "name" | "avatarUrl">;

export type AuthResponse = {
  accessToken: string;
  user: User;
};

export type SignupInput = {
  email: string;
  password: string;
  username: string;
  name: string;
};

/** POST /auth/signup 新規登録して、そのままログインする */
export const signup = async (input: SignupInput): Promise<AuthResponse> => {
  const response = await apiClient.post<AuthResponse>("/auth/signup", input);
  return response.data;
};

/** POST /auth/login */
export const login = async (
  email: string,
  password: string,
): Promise<AuthResponse> => {
  const response = await apiClient.post<AuthResponse>("/auth/login", {
    email,
    password,
  });
  return response.data;
};

/** GET /users/me ログイン中のユーザー情報（issue #31） */
export const getMe = async (): Promise<User> => {
  const response = await apiClient.get<User>("/users/me");
  return response.data;
};

/**
 * ログイン・新規登録の画面に出すエラーメッセージ。
 * 入力ミス（400）・パスワード違い（401）・重複（409）はサーバーの文言をそのまま出す。
 */
export function getAuthErrorMessage(error: unknown): string {
  const apiError: ApiError = toApiError(error);

  if (
    apiError.serverMessage &&
    (apiError.status === 400 ||
      apiError.status === 401 ||
      apiError.status === 409)
  ) {
    return apiError.serverMessage;
  }

  return apiError.message;
}
