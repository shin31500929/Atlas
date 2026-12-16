import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import Button from "../../../components/Button";
import { COLORS } from "../constants";
import MomentMediaView from "./MomentMediaView";

export type MomentDraft = {
  comment: string;
  media: {
    uri: string;
    mediaType: "image" | "video";
    mimeType: string | null;
    fileName: string | null;
  } | null;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  /** 端末に保存するだけなので、オフラインでも失敗しない */
  onSubmit: (draft: MomentDraft) => Promise<void>;
};

/** 撮影できる動画の長さ（秒）。長いと送るのに時間がかかるので抑える */
const VIDEO_MAX_DURATION_SEC = 60;
const COMMENT_MAX_LENGTH = 500;

function toMedia(asset: ImagePicker.ImagePickerAsset): MomentDraft["media"] {
  const mediaType = asset.type === "video" ? "video" : "image";
  return {
    uri: asset.uri,
    mediaType,
    mimeType: asset.mimeType ?? null,
    fileName: asset.fileName ?? null,
  };
}

/**
 * 記録中に「投稿」を押したときのシート。
 * 写真・動画（ライブラリかカメラ）とコメントを残せる。
 * 投稿は今いる場所・時刻と一緒に移動ログに付く。
 */
function MomentComposer({ visible, onClose, onSubmit }: Props) {
  const [comment, setComment] = useState("");
  const [media, setMedia] = useState<MomentDraft["media"]>(null);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setComment("");
    setMedia(null);
  };

  const handleClose = () => {
    if (saving) {
      return;
    }
    reset();
    onClose();
  };

  const pickFromLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("写真へのアクセスが許可されていません", "設定アプリから許可してください。");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.8,
      videoMaxDuration: VIDEO_MAX_DURATION_SEC,
    });
    if (!result.canceled && result.assets[0]) {
      setMedia(toMedia(result.assets[0]));
    }
  };

  const takeWithCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("カメラが許可されていません", "設定アプリから許可してください。");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.8,
      videoMaxDuration: VIDEO_MAX_DURATION_SEC,
    });
    if (!result.canceled && result.assets[0]) {
      setMedia(toMedia(result.assets[0]));
    }
  };

  const canSubmit = !saving && (comment.trim().length > 0 || media !== null);

  const handleSubmit = async () => {
    if (!canSubmit) {
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ comment: comment.trim(), media });
      reset();
      onClose();
    } catch (error) {
      console.error("[moment] 投稿の保存に失敗", error);
      Alert.alert("投稿できませんでした", "もう一度お試しください。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <Pressable onPress={handleClose} hitSlop={12}>
            <Text style={styles.cancel}>キャンセル</Text>
          </Pressable>
          <Text style={styles.title}>投稿</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.hint}>
            いまの場所と時刻と一緒に、この移動記録に残ります
          </Text>

          {media ? (
            <View>
              <MomentMediaView uri={media.uri} mediaType={media.mediaType} />
              <Pressable
                style={styles.removeMedia}
                onPress={() => setMedia(null)}
                hitSlop={8}
                accessibilityLabel="写真・動画を外す"
              >
                <MaterialCommunityIcons name="close" size={18} color={COLORS.white} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.pickRow}>
              <Pressable style={styles.pickButton} onPress={takeWithCamera}>
                <MaterialCommunityIcons name="camera" size={28} color={COLORS.primary} />
                <Text style={styles.pickText}>カメラで撮る</Text>
              </Pressable>
              <Pressable style={styles.pickButton} onPress={pickFromLibrary}>
                <MaterialCommunityIcons
                  name="image-multiple"
                  size={28}
                  color={COLORS.primary}
                />
                <Text style={styles.pickText}>写真・動画を選ぶ</Text>
              </Pressable>
            </View>
          )}

          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="コメントを残す"
            placeholderTextColor={COLORS.label}
            multiline
            maxLength={COMMENT_MAX_LENGTH}
            style={styles.input}
          />

          <Button
            text="投稿する"
            iconName="send"
            onPress={handleSubmit}
            loading={saving}
            disabled={!canSubmit}
            buttonColor={canSubmit ? COLORS.primary : COLORS.border}
            textColor={COLORS.white}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  cancel: {
    fontSize: 15,
    color: COLORS.primary,
    minWidth: 72,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.text,
  },
  headerSpacer: {
    minWidth: 72,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  hint: {
    fontSize: 12,
    color: COLORS.label,
  },
  pickRow: {
    flexDirection: "row",
    gap: 12,
  },
  pickButton: {
    flex: 1,
    height: 120,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  pickText: {
    fontSize: 13,
    color: COLORS.text,
  },
  removeMedia: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 100,
    fontSize: 15,
    color: COLORS.text,
    textAlignVertical: "top",
  },
});

export default MomentComposer;
