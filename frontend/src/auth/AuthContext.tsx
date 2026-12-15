import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getMe,
  login as loginApi,
  signup as signupApi,
  type AuthResponse,
  type SignupInput,
  type User,
} from "../api/auth";
import {
  ApiError,
  setAuthToken,
  setUnauthorizedHandler,
  toApiError,
} from "../api/client";
import { clearTrips } from "../screens/recording/storage/tripStorage";
import { invalidateCached } from "../state/queryCache";
import { deleteToken, loadToken, saveToken } from "./tokenStorage";

/**
 * 認証状態（issue #30）とログイン中のユーザー情報（issue #31）をアプリ全体で持つ。
 *
 *   const { isAuthenticated, user, login, logout } = useAuth();
 *
 * - トークンそのものはここに持たない。端末の安全な保存先（tokenStorage）と
 *   apiClient の中だけに置き、画面からは「ログインしているか」と「誰か」だけ見る。
 * - user は GET /users/me の結果を保持する。画面ごとに /users/me を呼び直さない。
 * - オフラインで起動したときも使えるよう、user は端末にも控えておく。
 */

export type AuthStatus =
  /** 起動直後、保存済みのトークンを確認している */
  | "restoring"
  | "signedOut"
  | "signedIn";

type AuthContextValue = {
  status: AuthStatus;
  isAuthenticated: boolean;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  logout: () => Promise<void>;
  /** サーバーから自分の情報を取り直す（プロフィール更新後など） */
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** オフライン起動用に控えておくユーザー情報の保存先 */
const USER_CACHE_KEY = "@atlas/auth-user";

async function readCachedUser(): Promise<User | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: User | null) {
  return user
    ? AsyncStorage.setItem(USER_CACHE_KEY, JSON.stringify(user))
    : AsyncStorage.removeItem(USER_CACHE_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("restoring");
  const [user, setUser] = useState<User | null>(null);
  // 401 のハンドラから最新の状態を見るため
  const statusRef = useRef<AuthStatus>("restoring");
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const signIn = useCallback(async ({ accessToken, user: nextUser }: AuthResponse) => {
    await saveToken(accessToken);
    setAuthToken(accessToken);
    // 前のユーザーの一覧や🔖の状態が残らないよう、キャッシュを捨てる
    invalidateCached();
    await writeCachedUser(nextUser);
    setUser(nextUser);
    setStatus("signedIn");
  }, []);

  const logout = useCallback(async () => {
    setAuthToken(null);
    invalidateCached();
    setUser(null);
    setStatus("signedOut");
    await Promise.all([
      deleteToken().catch(() => undefined),
      writeCachedUser(null).catch(() => undefined),
      // 前のユーザーの記録が次にログインした人のプロフィールに出ないよう、端末のキャッシュを消す
      clearTrips().catch(() => undefined),
    ]);
  }, []);

  // 起動時: 保存済みのトークンがあればログイン状態に戻す
  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      const token = await loadToken().catch(() => null);

      if (!token) {
        if (!cancelled) setStatus("signedOut");
        return;
      }

      setAuthToken(token);

      try {
        const me = await getMe();
        if (cancelled) return;
        await writeCachedUser(me);
        setUser(me);
        setStatus("signedIn");
      } catch (error) {
        if (cancelled) return;
        const apiError = toApiError(error);

        if (apiError.kind === "unauthorized") {
          // 期限切れ・無効なトークン
          await logout();
          return;
        }

        // サーバーに届かないだけなら、端末に控えたユーザーでそのまま使えるようにする
        const cached = await readCachedUser();
        if (cancelled) return;
        if (cached) {
          setUser(cached);
          setStatus("signedIn");
        } else {
          await logout();
        }
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  // どの API でも 401 が返ってきたら（トークン切れなど）ログイン画面に戻す
  useEffect(() => {
    setUnauthorizedHandler((error: ApiError) => {
      if (statusRef.current === "signedIn" && error.status === 401) {
        void logout();
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(
    async (email: string, password: string) => {
      await signIn(await loginApi(email.trim(), password));
    },
    [signIn],
  );

  const signup = useCallback(
    async (input: SignupInput) => {
      await signIn(
        await signupApi({
          ...input,
          email: input.email.trim(),
          username: input.username.trim(),
          name: input.name.trim(),
        }),
      );
    },
    [signIn],
  );

  const refreshUser = useCallback(async () => {
    const me = await getMe();
    await writeCachedUser(me);
    setUser(me);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      isAuthenticated: status === "signedIn",
      user,
      login,
      signup,
      logout,
      refreshUser,
    }),
    [status, user, login, signup, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth は AuthProvider の中で使ってください");
  }
  return context;
}
