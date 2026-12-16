import { Image, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";

type Props = {
  uri: string;
  mediaType: "image" | "video";
  style?: StyleProp<ViewStyle>;
};

function MomentVideo({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  // 勝手に再生はしない。再生ボタン（ネイティブのコントロール）で再生する
  const player = useVideoPlayer(uri);
  return (
    <VideoView
      player={player}
      style={[styles.media, style]}
      nativeControls
      contentFit="contain"
      fullscreenOptions={{ enable: true }}
    />
  );
}

/** 記録中の投稿の写真・動画を1つ表示する */
function MomentMediaView({ uri, mediaType, style }: Props) {
  if (mediaType === "video") {
    return <MomentVideo uri={uri} style={style} />;
  }
  return (
    <Image
      source={{ uri }}
      style={[styles.media, style as object]}
      resizeMode="cover"
    />
  );
}

const styles = StyleSheet.create({
  media: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    backgroundColor: "#000",
  },
});

export default MomentMediaView;
