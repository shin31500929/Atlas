import { useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import * as SplashScreen from "expo-splash-screen";
import { Provider as PaperProvider } from "react-native-paper";
import RootNavigator from "./src/navigation/RootNavigator";
import { startGpsLogSyncService } from "./src/screens/recording/offline/gpsLogSync";

SplashScreen.setOptions({
  duration: 1000,
  fade: true,
});

function App() {
  // オフライン中に端末へためた GPS ログを、ネットにつながったら自動でサーバーへ送る
  useEffect(() => startGpsLogSyncService(), []);

  return (
    <PaperProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </PaperProvider>
  );
}

export default App;
