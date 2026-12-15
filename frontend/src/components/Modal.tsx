import * as React from "react";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  Button,
  IconButton,
  Modal as PaperModal,
  Portal,
  Text,
} from "react-native-paper";
import { useAppTheme } from "../theme/ThemeContext";

type ModalAction = {
  label: string;
  onPress: () => void;
  /** 削除などの取り消せない操作は danger にすると赤くなる */
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  loading?: boolean;
};

type ModalComponentProps = {
  visible: boolean;
  /** 背景を押した・閉じるボタン・Android の戻るボタンで呼ばれる */
  onDismiss: () => void;
  title?: string;
  /** タイトルの下の説明文 */
  message?: string;
  children?: React.ReactNode;
  /** 下に並ぶボタン（右から primary → secondary の順に置く） */
  actions?: ModalAction[];
  /** false にすると背景を押しても閉じない（入力中など） */
  dismissable?: boolean;
  /** 右上に × を出す */
  showCloseButton?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** スマホでは画面幅いっぱい（左右に余白）、タブレット・Web ではこの幅で止める */
const MAX_WIDTH = 480;

/**
 * 共通のモーダル（issue #6）。React Native Paper の Modal + Portal で作っている。
 * PaperProvider の中ならどの画面からでも使える。
 *
 * 例:
 * <ModalComponent
 *   visible={open}
 *   onDismiss={() => setOpen(false)}
 *   title="投稿を削除しますか？"
 *   message="削除すると元に戻せません。"
 *   actions={[
 *     { label: "キャンセル", onPress: close, variant: "secondary" },
 *     { label: "削除", onPress: remove, variant: "danger" },
 *   ]}
 * />
 */
const ModalComponent = ({
  visible,
  onDismiss,
  title,
  message,
  children,
  actions,
  dismissable = true,
  showCloseButton = false,
  style,
}: ModalComponentProps) => {
  const theme = useAppTheme();
  const { width, height } = useWindowDimensions();

  return (
    <Portal>
      <PaperModal
        visible={visible}
        onDismiss={onDismiss}
        dismissable={dismissable}
        dismissableBackButton={dismissable}
        contentContainerStyle={[
          styles.container,
          {
            width: Math.min(width - theme.spacing.xl * 2, MAX_WIDTH),
            maxHeight: height * 0.85,
            backgroundColor: theme.colors.surface,
            borderRadius: theme.radius.lg,
            padding: theme.spacing.xl,
          },
          style,
        ]}
      >
        {(title || showCloseButton) && (
          <View style={styles.header}>
            {title ? (
              <Text variant="titleLarge" style={styles.title}>
                {title}
              </Text>
            ) : (
              <View style={styles.title} />
            )}
            {showCloseButton && (
              <IconButton
                icon="close"
                size={22}
                onPress={onDismiss}
                accessibilityLabel="閉じる"
                style={styles.closeButton}
              />
            )}
          </View>
        )}

        {message ? (
          <Text
            variant="bodyMedium"
            style={[styles.message, { color: theme.colors.textMuted }]}
          >
            {message}
          </Text>
        ) : null}

        {children ? (
          <ScrollView
            style={styles.body}
            contentContainerStyle={{ paddingTop: theme.spacing.sm }}
            bounces={false}
          >
            {children}
          </ScrollView>
        ) : null}

        {actions && actions.length > 0 ? (
          <View style={[styles.actions, { marginTop: theme.spacing.xl }]}>
            {actions.map((action) => (
              <Button
                key={action.label}
                mode={action.variant === "secondary" ? "text" : "contained"}
                buttonColor={
                  action.variant === "danger"
                    ? theme.colors.error
                    : action.variant === "secondary"
                      ? undefined
                      : theme.colors.primary
                }
                textColor={
                  action.variant === "secondary"
                    ? theme.colors.primary
                    : action.variant === "danger"
                      ? theme.colors.onError
                      : theme.colors.onPrimary
                }
                disabled={action.disabled}
                loading={action.loading}
                onPress={action.onPress}
                style={{ borderRadius: theme.radius.pill }}
                contentStyle={styles.actionContent}
              >
                {action.label}
              </Button>
            ))}
          </View>
        ) : null}
      </PaperModal>
    </Portal>
  );
};

const styles = StyleSheet.create({
  container: {
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
  },
  title: {
    flex: 1,
    fontWeight: "600",
  },
  closeButton: {
    margin: -8,
  },
  message: {
    marginTop: 8,
    lineHeight: 20,
  },
  body: {
    flexGrow: 0,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: 8,
  },
  actionContent: {
    paddingHorizontal: 8,
  },
});

export default ModalComponent;
