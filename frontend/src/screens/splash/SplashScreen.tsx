import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useThemeMode } from "../../theme/ThemeContext";

/** ネイティブのスプラッシュ（app.json）と同じ背景色にして、切り替わりを目立たなくする */
export const SPLASH_BACKGROUND = { light: "#3A7D7E", dark: "#1F4F50" } as const;

/** ロゴを見せる最低時間 */
const MIN_VISIBLE_MS = 1200;
const FADE_OUT_MS = 300;

type Props = {
  /** 起動時の読み込みが終わったか。true になってから MIN_VISIBLE_MS 後に閉じる */
  ready: boolean;
  /** 閉じ終わったら呼ばれる */
  onFinish: () => void;
};

/**
 * 起動時のスプラッシュ画面（issue #11）。
 * ネイティブのスプラッシュが消えた直後に、同じ色の上でロゴをアニメーションさせる。
 * 縦横・画面サイズに合わせてロゴと文字の大きさを変える。
 */
function SplashScreen({ ready, onFinish }: Props) {
  const { width, height } = useWindowDimensions();
  const { isDark } = useThemeMode();
  const shown = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const startedAt = useRef(Date.now()).current;

  // 短い辺を基準にすると、縦でも横でもタブレットでも収まる
  const base = Math.min(width, height);
  const landscape = width > height;
  const logoSize = clamp(base * (landscape ? 0.22 : 0.28), 72, 160);
  const titleSize = clamp(base * 0.11, 32, 64);
  const taglineSize = clamp(base * 0.04, 13, 18);

  useEffect(() => {
    Animated.spring(shown, {
      toValue: 1,
      friction: 7,
      tension: 40,
      useNativeDriver: true,
    }).start();
  }, [shown]);

  useEffect(() => {
    if (!ready) return;
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt));
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: FADE_OUT_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) onFinish();
      });
    }, wait);
    return () => clearTimeout(timer);
  }, [onFinish, opacity, ready, startedAt]);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.container,
        {
          backgroundColor: isDark
            ? SPLASH_BACKGROUND.dark
            : SPLASH_BACKGROUND.light,
          opacity,
        },
      ]}
      accessibilityRole="image"
      accessibilityLabel="Atlas を起動しています"
    >
      <Animated.View
        style={[
          landscape ? styles.rowContent : styles.columnContent,
          {
            opacity: shown,
            transform: [
              {
                scale: shown.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.85, 1],
                }),
              },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.logo,
            {
              width: logoSize,
              height: logoSize,
              borderRadius: logoSize / 2,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="map-marker-path"
            size={logoSize * 0.55}
            color="#FFFFFF"
          />
        </View>

        <View style={landscape ? styles.textLandscape : styles.textPortrait}>
          <Text style={[styles.title, { fontSize: titleSize }]}>Atlas</Text>
          <Text
            style={[
              styles.tagline,
              {
                fontSize: taglineSize,
                textAlign: landscape ? "left" : "center",
              },
            ]}
          >
            移動を記録して、旅をシェアしよう
          </Text>
        </View>
      </Animated.View>

      <ActivityIndicator
        color="rgba(255,255,255,0.8)"
        style={[styles.indicator, { bottom: clamp(height * 0.08, 24, 72) }]}
      />
    </Animated.View>
  );
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  columnContent: {
    alignItems: "center",
  },
  rowContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  logo: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.5)",
  },
  textPortrait: {
    alignItems: "center",
    marginTop: 20,
  },
  textLandscape: {
    marginLeft: 28,
  },
  title: {
    color: "#FFFFFF",
    fontWeight: "700",
    letterSpacing: 2,
  },
  tagline: {
    color: "rgba(255,255,255,0.85)",
    marginTop: 6,
  },
  indicator: {
    position: "absolute",
  },
});

export default SplashScreen;
