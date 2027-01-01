import type { Ref } from "react";
import { StyleSheet } from "react-native";
import type { StyleProp, TextInput, ViewStyle } from "react-native";
import { Searchbar } from "react-native-paper";
import { useAppTheme } from "../theme/ThemeContext";

type SearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  /** キーボードの検索ボタン（Enter）を押したとき */
  onSubmit?: () => void;
  /** × ボタンで消したとき（value は onChangeText("") でも空になる） */
  onClear?: () => void;
  placeholder?: string;
  /** 右側にくるくるを出す（検索中など） */
  loading?: boolean;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  /** focus() などを呼びたいときに渡す */
  ref?: Ref<TextInput>;
};

/**
 * 共通の検索バー（issue #10）。React Native Paper の Searchbar を
 * アプリの色に合わせて包んだもの。
 */
const SearchBar = ({
  value,
  onChangeText,
  onSubmit,
  onClear,
  placeholder = "検索キーワードを入力",
  loading = false,
  autoFocus = false,
  style,
  ref,
}: SearchBarProps) => {
  const { colors } = useAppTheme();
  return (
    <Searchbar
      ref={ref}
      mode="bar"
      value={value}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmit}
      onClearIconPress={onClear}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      iconColor={colors.textMuted}
      loading={loading}
      autoFocus={autoFocus}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      elevation={0}
      inputStyle={{ color: colors.onSurface, fontSize: 15, minHeight: 0 }}
      style={[
        {
          backgroundColor: colors.card,
          borderRadius: 24,
          height: 48,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
        },
        style,
      ]}
    />
  );
};

export default SearchBar;
