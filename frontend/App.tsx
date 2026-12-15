import { useCallback, useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import * as ExpoSplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import RootNavigator from "./src/navigation/RootNavigator";
import SplashScreen from "./src/screens/splash/SplashScreen";
import { AppThemeProvider, useThemeMode } from "./src/theme/ThemeContext";
import { AuthProvider, useAuth } from "./src/auth/AuthContext";
import { startGpsLogSyncService } from "./src/screens/recording/offline/gpsLogSync";
// 画面ロック中も GPS を取るタスクは、起動時に定義しておく必要がある（import するだけで定義される）
import { stopOrphanedBackgroundTracking } from "./src/screens/recording/offline/backgroundLocationTask";

// 保存しておいたテーマを読み終わるまで、ネイティブのスプラッシュを出しておく
void ExpoSplashScreen.preventAutoHideAsync();
ExpoSplashScreen.setOptions({
  duration: 1000,
  fade: true,
});

function AppContent() {
  const { ready: themeReady, isDark, navigationTheme } = useThemeMode();
  const { status, isAuthenticated } = useAuth();
  // テーマと、保存済みのログイン情報の確認が両方終わったら画面を出す
  const ready = themeReady && status !== "restoring";
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);

  // ネイティブのスプラッシュを閉じて、同じ色の JS のスプラッシュ（#11）に引き継ぐ
  useEffect(() => {
    if (themeReady) void ExpoSplashScreen.hideAsync();
  }, [themeReady]);

  // オフライン中に端末へためた GPS ログを、ネットにつながったら自動でサーバーへ送る（ログイン中だけ）
  useEffect(
    () => (isAuthenticated ? startGpsLogSyncService() : undefined),
    [isAuthenticated],
  );

  return (
    <>
      <NavigationContainer theme={navigationTheme}>
        <RootNavigator />
      </NavigationContainer>
      {!splashDone && <SplashScreen ready={ready} onFinish={finishSplash} />}
      <StatusBar style={!splashDone || isDark ? "light" : "dark"} />
    </>
  );
}

function App() {
  // 前回アプリが落ちたときなどに、位置の取得だけ残っていたら止める
  useEffect(() => {
    void stopOrphanedBackgroundTracking();
  }, []);

  return (
    <AppThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </AppThemeProvider>
  );
}

export default App;
