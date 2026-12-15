import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type RootStackParamList from "../../navigation/type";
import { DEMO_PRESENTATION } from "./constants";
import GpsRecordingScreen from "./GpsRecordingScreen";
import RecordingDemoScreen from "./RecordingDemoScreen";

type Props = NativeStackScreenProps<RootStackParamList, "Recording">;

/**
 * 記録画面の入口。
 * DEMO_PRESENTATION が true なら発表用のデモ（直線移動）、
 * false なら実際の GPS で記録する（オフライン対応）。
 */
function RecordingScreen(props: Props) {
  return DEMO_PRESENTATION ? (
    <RecordingDemoScreen {...props} />
  ) : (
    <GpsRecordingScreen {...props} />
  );
}

export default RecordingScreen;
