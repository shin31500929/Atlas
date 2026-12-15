import { useState } from "react";
import { Pressable, Text } from "react-native";
import { IconButton, TextInput } from "react-native-paper";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type RootStackParamList from "../../navigation/type";
import ButtonComponent from "../../components/Button";
import Input from "../../components/Input";
import { getAuthErrorMessage } from "../../api/auth";
import { useAuth } from "../../auth/AuthContext";
import AuthLayout from "./components/AuthLayout";
import { AUTH_COLORS, formStyles } from "./components/authStyles";

type Props = NativeStackScreenProps<RootStackParamList, "Signup">;

// サーバー（backend/src/auth/auth.service.ts）と同じルール
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
const PASSWORD_MIN_LENGTH = 8;
const NAME_MAX_LENGTH = 50;

type Form = {
  name: string;
  username: string;
  email: string;
  password: string;
  passwordConfirm: string;
};

type FieldErrors = Partial<Record<keyof Form, string>>;

function validate(form: Form): FieldErrors {
  const errors: FieldErrors = {};
  const name = form.name.trim();

  if (name.length === 0 || name.length > NAME_MAX_LENGTH) {
    errors.name = `表示名は1〜${NAME_MAX_LENGTH}文字で入力してください`;
  }
  if (!USERNAME_PATTERN.test(form.username.trim())) {
    errors.username = "半角英数字と _ で3〜20文字にしてください";
  }
  if (!EMAIL_PATTERN.test(form.email.trim())) {
    errors.email = "メールアドレスの形式が正しくありません";
  }
  if (form.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `${PASSWORD_MIN_LENGTH}文字以上にしてください`;
  }
  if (form.passwordConfirm !== form.password) {
    errors.passwordConfirm = "パスワードが一致しません";
  }
  return errors;
}

/**
 * 新規登録画面（issue #13）。
 * 登録に成功するとそのままログイン状態になり、ホームに切り替わる。
 */
function SignupScreen({ navigation }: Props) {
  const { signup } = useAuth();
  const [form, setForm] = useState<Form>({
    name: "",
    username: "",
    email: "",
    password: "",
    passwordConfirm: "",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (key: keyof Form) => (value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    // 直したところのエラーは消す
    if (fieldErrors[key]) {
      setFieldErrors((current) => ({ ...current, [key]: undefined }));
    }
  };

  const onSubmit = async () => {
    if (submitting) return;

    const errors = validate(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setError(null);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await signup({
        name: form.name,
        username: form.username,
        email: form.email,
        password: form.password,
      });
      // 画面の切り替えは RootNavigator が認証状態を見て行う
    } catch (e) {
      setError(getAuthErrorMessage(e));
      setSubmitting(false);
    }
  };

  const inputProps = {
    activeOutlineColor: AUTH_COLORS.primary,
    outlineColor: AUTH_COLORS.border,
    backgroundColor: AUTH_COLORS.background,
    style: formStyles.input,
    outlineStyle: formStyles.outline,
  };

  const fieldError = (key: keyof Form) =>
    fieldErrors[key] ? (
      <Text style={[formStyles.error, { marginTop: -6, marginLeft: 4 }]}>
        {fieldErrors[key]}
      </Text>
    ) : null;

  const passwordToggle = (
    <TextInput.Icon
      icon={showPassword ? "eye-off" : "eye"}
      onPress={() => setShowPassword((value) => !value)}
      accessibilityLabel={showPassword ? "パスワードを隠す" : "パスワードを表示"}
    />
  );

  return (
    <AuthLayout
      subtitle={"アカウントを作って\n旅の記録を残しましょう"}
      headerLeft={
        <IconButton
          icon="arrow-left"
          iconColor={AUTH_COLORS.text}
          onPress={() => navigation.goBack()}
          accessibilityLabel="ログイン画面に戻る"
        />
      }
      footer={
        <Pressable
          onPress={() => navigation.navigate("Login")}
          hitSlop={8}
          accessibilityRole="link"
        >
          <Text style={formStyles.footerText}>
            すでにアカウントをお持ちの方は
            <Text style={formStyles.link}>ログイン</Text>
          </Text>
        </Pressable>
      }
    >
      <Input
        label="表示名"
        value={form.name}
        onChangeText={update("name")}
        autoComplete="name"
        textContentType="name"
        error={!!fieldErrors.name}
        {...inputProps}
      />
      {fieldError("name")}

      <Input
        label="ユーザー名"
        value={form.username}
        onChangeText={update("username")}
        autoCapitalize="none"
        autoComplete="username"
        textContentType="username"
        error={!!fieldErrors.username}
        {...inputProps}
      />
      {fieldError("username") ?? (
        <Text style={formStyles.hint}>半角英数字と _ で3〜20文字</Text>
      )}

      <Input
        label="メールアドレス"
        value={form.email}
        onChangeText={update("email")}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        error={!!fieldErrors.email}
        {...inputProps}
      />
      {fieldError("email")}

      <Input
        label="パスワード"
        value={form.password}
        onChangeText={update("password")}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        right={passwordToggle}
        error={!!fieldErrors.password}
        {...inputProps}
      />
      {fieldError("password") ?? (
        <Text style={formStyles.hint}>{PASSWORD_MIN_LENGTH}文字以上</Text>
      )}

      <Input
        label="パスワード（確認）"
        value={form.passwordConfirm}
        onChangeText={update("passwordConfirm")}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void onSubmit()}
        error={!!fieldErrors.passwordConfirm}
        {...inputProps}
      />
      {fieldError("passwordConfirm")}

      {error ? <Text style={formStyles.error}>{error}</Text> : null}

      <ButtonComponent
        text="登録する"
        onPress={() => void onSubmit()}
        loading={submitting}
        buttonColor={AUTH_COLORS.primary}
        textColor="#FFFFFF"
        style={formStyles.submit}
      />
    </AuthLayout>
  );
}

export default SignupScreen;
