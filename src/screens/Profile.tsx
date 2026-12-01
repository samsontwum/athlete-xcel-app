import { useState } from "react";
import { Linking, View } from "react-native";
import { useTheme, type ThemeMode } from "../theme";
import { Button, Card, Choice, Label, Muted, Page, Strong, Title } from "../ui";
import { SITE_URL, supabase } from "../supabase";
import Fields from "./Fields";
import ProfileEdit from "./ProfileEdit";
import { t } from "../i18n";

/* Profile in three parts: me, my fields, and settings (theme, language, sign out). */
type Part = "me" | "fields" | "settings";

export default function Profile({ userId, name, email, isPlayer, onName }: { userId: string; name: string; email: string; isPlayer: boolean; onName: (name: string) => void }) {
  const [part, setPart] = useState<Part>("me");
  const [editing, setEditing] = useState(false);
  const [marking, setMarking] = useState(false);
  if (editing) return <ProfileEdit userId={userId} onBack={() => setEditing(false)} onSaved={onName} />;
  return (
    <View style={{ flex: 1 }}>
      {!marking && (
        <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 12 }}>
          <Title>{t("Profile")}</Title>
          <Choice<Part>
            options={[
              { value: "me", label: t("Me") },
              { value: "fields", label: t("My fields") },
              { value: "settings", label: t("Settings") },
            ]}
            value={part}
            onChange={setPart}
          />
        </View>
      )}
      <View style={{ flex: 1 }}>
        {part === "me" && <Me name={name} email={email} isPlayer={isPlayer} onEdit={() => setEditing(true)} />}
        {part === "fields" && <Fields onMarking={setMarking} />}
        {part === "settings" && <Settings />}
      </View>
    </View>
  );
}

function Me({ name, email, isPlayer, onEdit }: { name: string; email: string; isPlayer: boolean; onEdit: () => void }) {
  return (
    <Page>
      <Card>
        <Strong>{name || email}</Strong>
        {!!name && <Muted>{email}</Muted>}
        {isPlayer && <Button label={t("Edit profile")} onPress={onEdit} />}
        <Button label={t("My player passport")} onPress={() => Linking.openURL(`${SITE_URL}/player/profile`)} secondary />
      </Card>
    </Page>
  );
}

function Settings() {
  const { mode, setMode } = useTheme();
  return (
    <Page>
      <Card>
        <Label>{t("Theme")}</Label>
        <Choice<ThemeMode>
          options={[
            { value: "system", label: t("Automatic") },
            { value: "light", label: t("Light") },
            { value: "dark", label: t("Dark") },
          ]}
          value={mode}
          onChange={setMode}
        />
      </Card>
      <Card>
        <Label>{t("Language")}</Label>
        <Muted>{t("The app follows the language of your phone (Dutch, French or English).")}</Muted>
      </Card>
      <Button label={t("Sign out")} onPress={() => supabase.auth.signOut()} secondary />
    </Page>
  );
}
