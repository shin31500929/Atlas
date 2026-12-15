import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";
import { PaperProvider } from "react-native-paper";
import {
  darkTheme,
  lightTheme,
  navigationDarkTheme,
  navigationLightTheme,
  type AppTheme,
  type ThemeMode,
} from "./theme";

const STORAGE_KEY = "atlas.themeMode";

type ThemeContextValue = {
  /** ユーザーが選んだ設定 */
  mode: ThemeMode;
  /** 実際に使っているのがダークか（system のときは端末の設定で決まる） */
  isDark: boolean;
  theme: AppTheme;
  navigationTheme: typeof navigationLightTheme;
  setMode: (mode: ThemeMode) => void;
  /** 保存しておいた設定を読み終わったか（スプラッシュを閉じる目安） */
  ready: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const isThemeMode = (value: unknown): value is ThemeMode =>
  value === "light" || value === "dark" || value === "system";

/**
 * テーマをアプリ全体で共有する（issue #32）。
 * 選んだ設定は端末に保存し、次回起動時も同じ見た目で始める。
 * React Native Paper の PaperProvider もここで巻くので、
 * Paper の部品は何もしなくても切り替えに追従する。
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (!cancelled && isThemeMode(saved)) setModeState(saved);
      })
      .catch(() => {
        // 読めなければ system のまま
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      // 保存に失敗しても、今の起動中は切り替わっているので何もしない
    });
  }, []);

  const isDark = mode === "system" ? systemScheme === "dark" : mode === "dark";

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      isDark,
      theme: isDark ? darkTheme : lightTheme,
      navigationTheme: isDark ? navigationDarkTheme : navigationLightTheme,
      setMode,
      ready,
    }),
    [isDark, mode, ready, setMode],
  );

  return (
    <ThemeContext.Provider value={value}>
      <PaperProvider theme={value.theme}>{children}</PaperProvider>
    </ThemeContext.Provider>
  );
}

/** テーマの設定と切り替え */
export function useThemeMode() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useThemeMode は AppThemeProvider の中で使ってください");
  }
  return context;
}

/** 今のテーマ（色・余白など）。画面のスタイルで使う */
export function useAppTheme(): AppTheme {
  return useThemeMode().theme;
}
