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

/**
 * 画面遷移図のスプラッシュ（空 → 山 → 草原の写真）に寄せたグラデーションの色。
 * 一番上の色はネイティブのスプラッシュ（app.json）と同じにして、切り替わりを目立たなくする。
 */
const GRADIENT_STOPS = {
  light: ["#2F6E9E", "#6FA6CF", "#8FB7A0", "#3F7A4A", "#24502F"],
  dark: ["#173A55", "#2F5A78", "#3E6050", "#22432A", "#11281A"],
} as const;

/** グラデーションを細い帯の重ねで描く（追加のライブラリなしで iOS / Android / Web 共通） */
const GRADIENT_BANDS = 96;

const hexToRgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const gradientColors = (stops: readonly string[]) =>
  Array.from({ length: GRADIENT_BANDS }, (_, band) => {
    const t = (band / (GRADIENT_BANDS - 1)) * (stops.length - 1);
    const index = Math.min(Math.floor(t), stops.length - 2);
    const from = hexToRgb(stops[index]);
    const to = hexToRgb(stops[index + 1]);
    const [r, g, b] = from.map((value, i) =>
      Math.round(value + (to[i] - value) * (t - index)),
    );
    return `rgb(${r}, ${g}, ${b})`;
  });

const GRADIENTS = {
  light: gradientColors(GRADIENT_STOPS.light),
  dark: gradientColors(GRADIENT_STOPS.dark),
};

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
      style={[StyleSheet.absoluteFill, styles.container, { opacity }]}
      accessibilityRole="image"
      accessibilityLabel="Atlas を起動しています"
    >
      <View style={StyleSheet.absoluteFill}>
        {(isDark ? GRADIENTS.dark : GRADIENTS.light).map((color, band) => (
          <View key={band} style={{ flex: 1, backgroundColor: color }} />
        ))}
      </View>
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
          {/* 方位磁針の4つの目盛り（上だけ大きくして北を示す） */}
          {(["top", "right", "bottom", "left"] as const).map((side) => (
            <View
              key={side}
              style={[
                styles.tick,
                tickStyle(side, logoSize, side === "top" ? 1.6 : 1),
              ]}
            />
          ))}
          <MaterialCommunityIcons
            name="image-filter-hdr"
            size={logoSize * 0.58}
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
            Travel Log App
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

/** ロゴの円の外側に、辺ごとに小さな三角（目盛り）を置く */
const tickStyle = (
  side: "top" | "right" | "bottom" | "left",
  logoSize: number,
  scale: number,
) => {
  const half = logoSize * 0.07 * scale;
  const length = logoSize * 0.12 * scale;
  const offset = -length + 2;
  const base = {
    borderLeftWidth: half,
    borderRightWidth: half,
    borderBottomWidth: length,
  };
  switch (side) {
    case "top":
      return { ...base, top: offset, transform: [{ rotate: "0deg" }] };
    case "bottom":
      return { ...base, bottom: offset, transform: [{ rotate: "180deg" }] };
    case "right":
      return {
        ...base,
        right: offset - half + length / 2,
        transform: [{ rotate: "90deg" }],
      };
    case "left":
      return {
        ...base,
        left: offset - half + length / 2,
        transform: [{ rotate: "-90deg" }],
      };
  }
};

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
    borderWidth: 4,
    borderColor: "#FFFFFF",
  },
  tick: {
    position: "absolute",
    width: 0,
    height: 0,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#FFFFFF",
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
    textShadowColor: "rgba(0,0,0,0.25)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  tagline: {
    color: "#FFFFFF",
    marginTop: 4,
    letterSpacing: 1,
  },
  indicator: {
    position: "absolute",
  },
});

export default SplashScreen;
