import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { getErrorMessage } from "../api/client";
import { useAppTheme } from "../theme/ThemeContext";
import ModalComponent from "./Modal";

type Props = {
  /** 「削除」を押したときに呼ばれる。失敗したら throw すれば確認画面にエラーを出す */
  onConfirm: () => Promise<void>;
  /** 確認画面のタイトル */
  title?: string;
  /** 確認画面の説明文 */
  message?: string;
  /** ボタンの読み上げラベル */
  accessibilityLabel?: string;
  size?: number;
  color?: string;
};

/**
 * 🗑 ボタン。押すと「削除しますか？」の確認を出し、OK なら onConfirm を呼ぶ。
 * 自分の投稿・記録中の投稿の削除で使う。
 */
function DeleteButton({
  onConfirm,
  title = "投稿を削除しますか？",
  message = "削除すると元に戻せません。",
  accessibilityLabel = "投稿を削除",
  size = 20,
  color,
}: Props) {
  const theme = useAppTheme();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (deleting) return;
    setOpen(false);
    setError(null);
  };

  const remove = async () => {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm();
      setOpen(false);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={8}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Ionicons
          name="trash-outline"
          size={size}
          color={color ?? theme.colors.textMuted}
        />
      </Pressable>
      <ModalComponent
        visible={open}
        onDismiss={close}
        dismissable={!deleting}
        title={title}
        message={message}
        actions={[
          {
            label: "キャンセル",
            onPress: close,
            variant: "secondary",
            disabled: deleting,
          },
          {
            label: "削除",
            onPress: () => void remove(),
            variant: "danger",
            loading: deleting,
            disabled: deleting,
          },
        ]}
      >
        {error ? (
          <Text style={[styles.error, { color: theme.colors.error }]}>
            {error}
          </Text>
        ) : null}
      </ModalComponent>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: 4,
  },
  pressed: {
    opacity: 0.5,
  },
  error: {
    fontSize: 13,
  },
});

export default DeleteButton;
