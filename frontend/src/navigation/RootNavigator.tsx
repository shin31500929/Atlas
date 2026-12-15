import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useAuth } from "../auth/AuthContext";
import { View } from "react-native";
import Loading from "../components/Loading";
import LoginScreen from "../screens/auth/LoginScreen";
import SignupScreen from "../screens/auth/SignupScreen";
import PostScreen from "../screens/post/PostScreen";
import PostDetailScreen from "../screens/detail/PostDetailScreen";
import ConfirmScreen from "../screens/recording/ConfirmScreen";
import DestinationSetupScreen from "../screens/recording/DestinationSetupScreen";
import RecordingMapScreen from "../screens/recording/RecordingMapScreen";
import RecordingScreen from "../screens/recording/RecordingScreen";
import MainTabNavigator from "./MainTabNavigator";
import type RootStackParamList from "./type";

const Stack = createNativeStackNavigator<RootStackParamList>();

function RootNavigator() {
  const { status } = useAuth();

  // 保存済みのログイン情報を確認している間
  if (status === "restoring") {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Loading size="large" color="#3A7D7E" />
      </View>
    );
  }

  // ログインしていなければ Login / Signup だけを出す（issue #30）
  if (status === "signedOut") {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Signup" component={SignupScreen} />
      </Stack.Navigator>
    );
  }

  return (
    <Stack.Navigator>
      <Stack.Screen
        name="MainTabs"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Post"
        component={PostScreen}
        options={{ title: "投稿" }}
      />
      <Stack.Screen
        name="DestinationSetup"
        component={DestinationSetupScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Recording"
        component={RecordingScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Confirm"
        component={ConfirmScreen}
        options={{
          presentation: "modal",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="RecordingMap"
        component={RecordingMapScreen}
        options={{ title: "記録詳細" }}
      />
      <Stack.Screen
        name="PostDetail"
        component={PostDetailScreen}
        options={{ title: "投稿" }}
      />
    </Stack.Navigator>
  );
}

export default RootNavigator;
