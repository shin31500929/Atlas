import type { NavigatorScreenParams } from "@react-navigation/native";
import type TabParamList from "./TabType";
import type {
  LatLng,
  RecordingSession,
  TripRecord,
} from "../screens/recording/types";

type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  MainTabs: NavigatorScreenParams<TabParamList> | undefined;
  DestinationSetup: undefined;
  Recording:
    | {
        /** 目的地なしで始めたときは undefined */
        destination?: LatLng;
        startLocation?: LatLng;
      }
    | undefined;
  Confirm: {
    session: RecordingSession;
    /** サーバーの記録 ID（オフラインでまだ作れていなければ null） */
    recordId?: string | null;
    /** 端末の GPS ログ ID。GPS 記録のときだけ入る */
    logId?: string | null;
  };
  /**
   * trip をそのまま渡すか、recordId だけ渡して画面側で取り直すかの2通り。
   * 記録タブからは trip、タイムラインの投稿からは recordId で開く。
   */
  RecordingMap: { trip?: TripRecord; recordId?: string } | undefined;
  /** 投稿の詳細（issue #16） */
  PostDetail: { postId: string };
};

export default RootStackParamList;
