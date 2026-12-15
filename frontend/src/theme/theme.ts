import {
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationDefaultTheme,
} from "@react-navigation/native";
import {
  adaptNavigationTheme,
  MD3DarkTheme,
  MD3LightTheme,
  type MD3Theme,
} from "react-native-paper";

/**
 * アプリの見た目に関する設定（issue #32）。
 * - colors: React Native Paper の MD3 の色 + Atlas 独自の色
 * - fonts: Paper の MD3 フォント設定をそのまま使う
 * - spacing / radius: 余白と角丸の共通値
 */

/** ユーザーが選べるテーマ。system は端末の設定（ライト/ダーク）に合わせる */
export type ThemeMode = "light" | "dark" | "system";

export const THEME_MODES: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "端末の設定に合わせる" },
  { value: "light", label: "ライト" },
  { value: "dark", label: "ダーク" },
];

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  pill: 28,
} as const;

/** Paper の色に足している Atlas 独自の色 */
type AtlasColors = {
  /** 補足の文字（ラベル・日時など） */
  textMuted: string;
  /** カードの枠線など */
  border: string;
  /** 記録中・成功を表す色 */
  success: string;
};

export type AppTheme = MD3Theme & {
  colors: MD3Theme["colors"] & AtlasColors;
  spacing: typeof spacing;
  radius: typeof radius;
};

/** ブランドカラー（記録画面などで使っている COLORS.primary と同じ） */
export const BRAND_PRIMARY = "#3A7D7E";

export const lightTheme: AppTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: BRAND_PRIMARY,
    onPrimary: "#FFFFFF",
    primaryContainer: "#BCEBEB",
    onPrimaryContainer: "#002020",
    secondary: "#4A6360",
    background: "#FFFFFF",
    surface: "#FFFFFF",
    onSurface: "#283D36",
    onBackground: "#283D36",
    surfaceVariant: "#E8EDEA",
    onSurfaceVariant: "#6B7974",
    outline: "#A8BAB2",
    error: "#E53935",
    textMuted: "#6B7974",
    border: "#A8BAB2",
    success: "#4CAF50",
  },
  spacing,
  radius,
};

export const darkTheme: AppTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: "#7FCFD0",
    onPrimary: "#003738",
    primaryContainer: "#1F5F60",
    onPrimaryContainer: "#BCEBEB",
    secondary: "#B1CCC8",
    background: "#111615",
    surface: "#111615",
    onSurface: "#E0E6E3",
    onBackground: "#E0E6E3",
    surfaceVariant: "#2A3331",
    onSurfaceVariant: "#A9B6B1",
    outline: "#53625D",
    error: "#FF8A80",
    textMuted: "#A9B6B1",
    border: "#3E4B47",
    success: "#81C784",
  },
  spacing,
  radius,
};

const { LightTheme: navLightBase, DarkTheme: navDarkBase } =
  adaptNavigationTheme({
    reactNavigationLight: NavigationDefaultTheme,
    reactNavigationDark: NavigationDarkTheme,
    materialLight: lightTheme,
    materialDark: darkTheme,
  });

const navigationColors = (theme: AppTheme) => ({
  // ヘッダー・タブバーを画面と同じ色にそろえる
  card: theme.colors.surface,
  background: theme.colors.background,
  border: theme.colors.border,
});

/** React Navigation（ヘッダー・タブバー）用のテーマ */
export const navigationLightTheme = {
  ...NavigationDefaultTheme,
  ...navLightBase,
  colors: { ...navLightBase.colors, ...navigationColors(lightTheme) },
  fonts: NavigationDefaultTheme.fonts,
};
export const navigationDarkTheme = {
  ...NavigationDarkTheme,
  ...navDarkBase,
  colors: { ...navDarkBase.colors, ...navigationColors(darkTheme) },
  fonts: NavigationDarkTheme.fonts,
};
