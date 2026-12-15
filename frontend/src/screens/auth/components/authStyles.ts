import { StyleSheet } from "react-native";
import { COLORS } from "../../recording/constants";

export const AUTH_COLORS = {
  primary: COLORS.primary,
  text: COLORS.text,
  label: COLORS.label,
  border: COLORS.border,
  error: COLORS.stop,
  background: COLORS.white,
} as const;

/** ログイン・新規登録で共通のフォームの見た目 */
export const formStyles = StyleSheet.create({
  input: {
    marginBottom: 12,
  },
  outline: {
    borderRadius: 12,
  },
  error: {
    color: AUTH_COLORS.error,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  hint: {
    color: AUTH_COLORS.label,
    fontSize: 12,
    marginTop: -6,
    marginBottom: 12,
    marginLeft: 4,
  },
  submit: {
    marginTop: 8,
  },
  link: {
    color: AUTH_COLORS.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  footerText: {
    color: AUTH_COLORS.label,
    fontSize: 14,
  },
});
