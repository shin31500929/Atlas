import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { TextInput } from "react-native-paper";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type RootStackParamList from "../../navigation/type";
import ButtonComponent from "../../components/Button";
import Input from "../../components/Input";
import { getAuthErrorMessage } from "../../api/auth";
import { useAuth } from "../../auth/AuthContext";
import AuthLayout from "./components/AuthLayout";
import { AUTH_COLORS, formStyles } from "./components/authStyles";

type Props = NativeStackScreenProps<RootStackParamList, "Login">;

type SocialProvider = {
  key: string;
  label: string;
  icon: string;
};

const SOCIAL_PROVIDERS: SocialProvider[] = [
  { key: "google", label: "Googleでログイン", icon: "google" },
  { key: "apple", label: "Appleでサインイン", icon: "apple" },
  { key: "x", label: "Xでログイン", icon: "x-twitter" },
];

/**
 * ログイン画面（issue #12）。
 * メールアドレスとパスワードでログインする。成功すると AuthContext が
 * ログイン状態になり、RootNavigator が自動でホームに切り替える。
 */
function LoginScreen({ navigation }: Props) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canSubmit = email.trim().length > 0 && password.length > 0;

  const onSubmit = async () => {
    if (!canSubmit || submitting) {
      setError(
        canSubmit ? null : "メールアドレスとパスワードを入力してください",
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await login(email, password);
      // 画面の切り替えは RootNavigator が認証状態を見て行う
    } catch (e) {
      setError(getAuthErrorMessage(e));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      subtitle={"ログインして\n旅の記録を始めましょう"}
      footer={
        <Pressable
          onPress={() => navigation.navigate("Signup")}
          hitSlop={8}
          accessibilityRole="link"
        >
          <Text style={formStyles.footerText}>
            アカウントをお持ちでない方は
            <Text style={formStyles.link}>こちら</Text>
          </Text>
        </Pressable>
      }
    >
      <Input
        label="メールアドレス"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        activeOutlineColor={AUTH_COLORS.primary}
        outlineColor={AUTH_COLORS.border}
        backgroundColor={AUTH_COLORS.background}
        style={formStyles.input}
        outlineStyle={formStyles.outline}
      />
      <Input
        label="パスワード"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void onSubmit()}
        right={
          <TextInput.Icon
            icon={showPassword ? "eye-off" : "eye"}
            onPress={() => setShowPassword((value) => !value)}
            accessibilityLabel={
              showPassword ? "パスワードを隠す" : "パスワードを表示"
            }
          />
        }
        activeOutlineColor={AUTH_COLORS.primary}
        outlineColor={AUTH_COLORS.border}
        backgroundColor={AUTH_COLORS.background}
        style={formStyles.input}
        outlineStyle={formStyles.outline}
      />

      {error ? <Text style={formStyles.error}>{error}</Text> : null}

      <ButtonComponent
        text="ログイン"
        onPress={() => void onSubmit()}
        loading={submitting}
        buttonColor={AUTH_COLORS.primary}
        textColor="#FFFFFF"
        style={formStyles.submit}
      />

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>または</Text>
        <View style={styles.dividerLine} />
      </View>

      {SOCIAL_PROVIDERS.map((provider) => (
        <ButtonComponent
          key={provider.key}
          text={provider.label}
          mode="outlined"
          icon={({ color }) => (
            <FontAwesome6 name={provider.icon} size={18} color={color} brand />
          )}
          onPress={() =>
            setNotice(
              "SNS アカウントでのログインは準備中です。メールアドレスでログインしてください",
            )
          }
          buttonColor={AUTH_COLORS.background}
          textColor={AUTH_COLORS.text}
          borderColor={AUTH_COLORS.border}
          style={styles.socialButton}
        />
      ))}

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: AUTH_COLORS.border,
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
    color: AUTH_COLORS.label,
  },
  socialButton: {
    marginBottom: 10,
  },
  notice: {
    fontSize: 12,
    lineHeight: 18,
    color: AUTH_COLORS.label,
    textAlign: "center",
    marginTop: 4,
  },
});

export default LoginScreen;
