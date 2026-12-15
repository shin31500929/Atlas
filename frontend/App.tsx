import { useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import * as SplashScreen from "expo-splash-screen";
import { Provider as PaperProvider } from "react-native-paper";
import RootNavigator from "./src/navigation/RootNavigator";
import { startGpsLogSyncService } from "./src/screens/recording/offline/gpsLogSync";
// 画面ロック中も GPS を取るタスクは、起動時に定義しておく必要がある（import するだけで定義される）
import { stopOrphanedBackgroundTracking } from "./src/screens/recording/offline/backgroundLocationTask";

SplashScreen.setOptions({
  duration: 1000,
  fade: true,
});

function App() {
  // オフライン中に端末へためた GPS ログを、ネットにつながったら自動でサーバーへ送る
  useEffect(() => startGpsLogSyncService(), []);

  // 前回アプリが落ちたときなどに、位置の取得だけ残っていたら止める
  useEffect(() => {
    void stopOrphanedBackgroundTracking();
  }, []);

  return (
    <PaperProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </PaperProvider>
  );
}

export default App;
