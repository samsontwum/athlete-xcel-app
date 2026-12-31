import { useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, Text } from "react-native";
import { SITE_URL, supabase, supabaseReady } from "../supabase";
import { useTheme } from "../theme";
import { Back, Brand, Button, ErrorText, Input, Muted, Page, Title } from "../ui";
import { t } from "../i18n";

export default function Login({ onBack }: { onBack: () => void }) {
  const { c } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn() {
    setError("");
    if (!supabaseReady) return setError(t("The app is not set up yet (Supabase)."));
    setBusy(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signInError) setError(t("Email or password is not correct."));
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <Page>
        <Back onPress={onBack} />
        <Brand />
        <Title>{t("Sign in")}</Title>
        <Muted>{t("Sign in with your ATHLETE-XCEL account.")}</Muted>
        <Input
          placeholder={t("Email")}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
          value={email}
          onChangeText={setEmail}
        />
        <Input
          placeholder={t("Password")}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={signIn}
        />
        {!!error && <ErrorText>{error}</ErrorText>}
        <Button label={busy ? t("Signing in…") : t("Sign in")} onPress={signIn} disabled={busy || !email || !password} />
        <Pressable onPress={() => Linking.openURL(`${SITE_URL}/forgot-password`)} style={{ paddingVertical: 8 }}>
          <Text style={{ color: c.green, fontWeight: "700", textAlign: "center" }}>{t("Forgot your password?")}</Text>
        </Pressable>
        <Muted>{t("Do you use Google on the website? Choose “Forgot your password?” once and set a password for the same email address.")}</Muted>
      </Page>
    </KeyboardAvoidingView>
  );
}
