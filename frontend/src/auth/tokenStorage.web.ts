/**
 * Web 版のトークン保存先。expo-secure-store は Web に対応していないので localStorage を使う。
 * （Web は開発中の確認用。本番のアプリは iOS / Android の tokenStorage.ts を使う）
 */

const TOKEN_KEY = "atlas.accessToken";

const storage = (): Storage | null =>
  typeof window !== "undefined" && window.localStorage ? window.localStorage : null;

export async function loadToken(): Promise<string | null> {
  return storage()?.getItem(TOKEN_KEY) ?? null;
}

export async function saveToken(token: string): Promise<void> {
  storage()?.setItem(TOKEN_KEY, token);
}

export async function deleteToken(): Promise<void> {
  storage()?.removeItem(TOKEN_KEY);
}
