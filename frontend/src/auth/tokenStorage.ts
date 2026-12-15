import * as SecureStore from "expo-secure-store";

/**
 * アクセストークンの保存先（issue #25）。
 *
 * iOS は Keychain、Android は Keystore で暗号化された領域に保存されるので、
 * アプリを閉じてもログイン状態が残り、ほかのアプリからは読めない。
 * Web は tokenStorage.web.ts（SecureStore が Web に無いため）。
 *
 * トークンは画面の状態（AuthContext）には持たせず、ここと apiClient の中だけに置く。
 */

const TOKEN_KEY = "atlas.accessToken";

export function loadToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export function saveToken(token: string): Promise<void> {
  return SecureStore.setItemAsync(TOKEN_KEY, token);
}

export function deleteToken(): Promise<void> {
  return SecureStore.deleteItemAsync(TOKEN_KEY);
}
