import type { Ref } from "react";
import type { StyleProp, TextInput, ViewStyle } from "react-native";
import { Searchbar } from "react-native-paper";
import { COLORS } from "../screens/recording/constants";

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
}: SearchBarProps) => (
  <Searchbar
    ref={ref}
    mode="bar"
    value={value}
    onChangeText={onChangeText}
    onSubmitEditing={onSubmit}
    onClearIconPress={onClear}
    placeholder={placeholder}
    placeholderTextColor={COLORS.label}
    iconColor={COLORS.label}
    loading={loading}
    autoFocus={autoFocus}
    autoCapitalize="none"
    autoCorrect={false}
    returnKeyType="search"
    elevation={0}
    inputStyle={{ color: COLORS.text, fontSize: 15, minHeight: 0 }}
    style={[
      {
        backgroundColor: "#F1F4F2",
        borderRadius: 14,
        height: 48,
      },
      style,
    ]}
  />
);

export default SearchBar;
