import { Linking, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Button, Muted, Page } from "../ui";
import { SITE_URL } from "../supabase";
import { t } from "../i18n";

/* The first screen: what ATHLETE-XCEL is, and sign in or create an account. */
export default function Start({ onSignIn }: { onSignIn: () => void }) {
  const { c } = useTheme();
  return (
    <Page>
      <View style={{ marginTop: 48, gap: 14 }}>
        <Text style={{ fontSize: 13, fontWeight: "900", letterSpacing: 2, color: c.green }}>ATHLETE-XCEL</Text>
        {/* The slogan stays in English in every language. */}
        <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 3, color: c.gold }}>TRAIN · TRACK · IMPROVE · GET DISCOVERED</Text>
        <Text style={{ fontSize: 46, lineHeight: 50, fontWeight: "900", color: c.ink, fontStyle: "italic" }}>
          More than talent.{"\n"}
          <Text style={{ color: c.green }}>Progress.</Text>
        </Text>
        <Text style={{ fontSize: 16, lineHeight: 24, color: c.muted }}>
          {t("Read your GPS vest, see your numbers and build your player passport. Clubs and verified scouts follow how you grow.")}
        </Text>
      </View>
      <View style={{ marginTop: 24, gap: 4 }}>
        <Button label={t("Sign in")} onPress={onSignIn} />
        <Button label={t("Create an account")} onPress={() => Linking.openURL(`${SITE_URL}/signup`)} secondary />
        <View style={{ marginTop: 10 }}>
          <Muted center>{t("Only data from the GPS vest counts.")}</Muted>
        </View>
      </View>
    </Page>
  );
}
