import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { AUTH_COLORS } from "./authStyles";

/** 横に広い画面（タブレット・Web）でもフォームが伸びすぎないようにする */
const FORM_MAX_WIDTH = 420;

type Props = {
  /** ロゴの下の案内文 */
  subtitle: string;
  children: ReactNode;
  /** 一番下に置くもの（「アカウントをお持ちでない方は…」など） */
  footer?: ReactNode;
  /** 左上に置くもの（戻るボタンなど） */
  headerLeft?: ReactNode;
};

/**
 * ログイン・新規登録画面の共通レイアウト（issue #12 / #13）。
 * ロゴ・案内文・フォーム・フッターを縦に並べ、
 * キーボードが出ても隠れないようスクロールできるようにしている。
 */
function AuthLayout({ subtitle, children, footer, headerLeft }: Props) {
  const { width, height } = useWindowDimensions();
  // 小さい画面では余白とロゴを詰める
  const compact = height < 700 || width < 360;

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {headerLeft ? <View style={styles.headerLeft}>{headerLeft}</View> : null}
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingVertical: compact ? 16 : 40 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.inner}>
            <View style={[styles.logoArea, { marginBottom: compact ? 20 : 36 }]}>
              <MaterialCommunityIcons
                name="compass-rose"
                size={compact ? 40 : 52}
                color={AUTH_COLORS.primary}
              />
              <Text style={[styles.logo, { fontSize: compact ? 34 : 42 }]}>
                Atlas
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>

            {children}

            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: AUTH_COLORS.background,
  },
  flex: {
    flex: 1,
  },
  headerLeft: {
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  inner: {
    width: "100%",
    maxWidth: FORM_MAX_WIDTH,
    alignSelf: "center",
  },
  logoArea: {
    alignItems: "center",
  },
  logo: {
    fontWeight: "700",
    color: AUTH_COLORS.text,
    letterSpacing: 1,
    marginTop: 4,
  },
  subtitle: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 22,
    color: AUTH_COLORS.text,
    textAlign: "center",
  },
  footer: {
    marginTop: 28,
    alignItems: "center",
  },
});

export default AuthLayout;
