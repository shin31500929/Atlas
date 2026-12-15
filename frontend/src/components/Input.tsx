import type { ComponentProps } from "react";
import { TextInput } from "react-native-paper";
import { StyleProp, TextStyle, ViewStyle } from "react-native";

type PaperTextInputProps = ComponentProps<typeof TextInput>;

type InputProps = {
  value: string;
  onChangeText: (text: string) => void;

  activeOutlineColor?: string;
  outlineColor?: string;
  textColor?: string;

  placeholder?: string;
  placeholderTextColor?: string;
  backgroundColor?: string;

  style?: StyleProp<TextStyle | ViewStyle>;
  outlineStyle?: StyleProp<ViewStyle>;

  // ↓ フォーム（ログイン・新規登録など）用。指定しなければ今までどおり
  label?: string;
  error?: boolean;
  secureTextEntry?: boolean;
  keyboardType?: PaperTextInputProps["keyboardType"];
  autoCapitalize?: PaperTextInputProps["autoCapitalize"];
  autoComplete?: PaperTextInputProps["autoComplete"];
  textContentType?: PaperTextInputProps["textContentType"];
  returnKeyType?: PaperTextInputProps["returnKeyType"];
  onSubmitEditing?: PaperTextInputProps["onSubmitEditing"];
  /** 右端に置くもの（パスワードの表示切り替えなど） */
  right?: PaperTextInputProps["right"];
  editable?: boolean;
};

const Input = ({
  value,
  onChangeText,
  activeOutlineColor,
  outlineColor,
  textColor,
  placeholder,
  placeholderTextColor,
  backgroundColor,
  style,
  outlineStyle,
  ...formProps
}: InputProps) => (
  <TextInput
    mode="outlined"
    value={value}
    onChangeText={onChangeText}
    textColor={textColor}
    placeholder={placeholder}
    placeholderTextColor={placeholderTextColor}
    activeOutlineColor={activeOutlineColor}
    outlineColor={outlineColor}
    style={[
      {
        backgroundColor: backgroundColor,
      },
      style,
    ]}
    outlineStyle={outlineStyle}
    {...formProps}
  />
);

export default Input;
