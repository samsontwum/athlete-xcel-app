import { useCallback, useEffect, useState } from "react";
import { Image, Linking, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Button, Card, Label, Muted, Page, Title } from "../ui";
import { SITE_URL, supabase } from "../supabase";
import Fields from "./Fields";
import ProfileEdit from "./ProfileEdit";
import SettingsPage, { ListRow, settingsRows, ThemeChoice, type SettingsPart } from "./Settings";
import { t } from "../i18n";

/*
 * Profile on one page: who you are at the top, then your things (passport,
 * fields) and the settings as a list. Each row opens its own page.
 */
type Open = null | "edit" | "fields" | SettingsPart;
type Header = { full_name: string | null; position: string | null; current_club: string | null; profile_photo_url: string | null };

export type ProfileStart = { part: "fields" | "newField" | "settings"; n: number };

export default function Profile({
  userId,
  name,
  email,
  role,
  onName,
  start,
}: {
  userId: string;
  name: string;
  email: string;
  role: string | null;
  onName: (name: string) => void;
  /** Open on a part, from the menus on Home. */
  start?: ProfileStart | null;
}) {
  const { c } = useTheme();
  const [open, setOpen] = useState<Open | "newField">(start?.part === "fields" || start?.part === "newField" ? start.part : null);
  const [header, setHeader] = useState<Header | null>(null);
  const isPlayer = role === "player";

  const load = useCallback(() => {
    supabase
      .from("profiles")
      .select("full_name, position, current_club, profile_photo_url")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => setHeader((data as Header | null) ?? null));
  }, [userId]);

  useEffect(load, [load]);

  const back = () => {
    setOpen(null);
    load();
  };

  if (open === "edit") return <ProfileEdit userId={userId} onBack={back} onSaved={onName} />;
  if (open === "fields" || open === "newField") return <Fields onBack={back} startNew={open === "newField"} />;
  if (open) return <SettingsPage part={open} userId={userId} email={email} role={role} onBack={back} />;

  const shownName = header?.full_name || name || email;
  const line = [header?.position, header?.current_club].filter(Boolean).join(" · ");
  const rows = settingsRows(role);

  return (
    <Page>
      <Title>{t("Profile")}</Title>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, overflow: "hidden", backgroundColor: c.line, alignItems: "center", justifyContent: "center" }}>
            {header?.profile_photo_url ? (
              <Image source={{ uri: header.profile_photo_url }} style={{ width: 64, height: 64 }} />
            ) : (
              <Text style={{ fontSize: 24, fontWeight: "900", color: c.muted }}>{(shownName.trim()[0] ?? "?").toUpperCase()}</Text>
            )}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 18, fontWeight: "900", color: c.ink }}>{shownName}</Text>
            {!!line && <Muted>{line}</Muted>}
            <Muted>{email}</Muted>
          </View>
        </View>
        {isPlayer && <Button label={t("Edit profile")} onPress={() => setOpen("edit")} />}
      </Card>

      <Label>{t("My ATHLETE-XCEL")}</Label>
      <Card style={{ padding: 0, gap: 0 }}>
        {isPlayer && <ListRow first title={t("My player passport")} text={t("How clubs and scouts see you.")} onPress={() => Linking.openURL(`${SITE_URL}/player/profile`)} external />}
        {role === "scout" ? (
          <ListRow first title={t("Scout area on the website")} text={t("Full reports, saved searches and the export to Excel.")} onPress={() => Linking.openURL(`${SITE_URL}/scout`)} external />
        ) : (
          <ListRow first={!isPlayer} title={t("My fields")} text={t("The pitches you marked, for the heat map and the replay.")} onPress={() => setOpen("fields")} />
        )}
      </Card>

      <Label>{t("Settings")}</Label>
      <Card>
        <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{t("Theme")}</Text>
        <ThemeChoice />
        <Muted>{t("The app follows the language of your phone (Dutch, French or English).")}</Muted>
      </Card>
      <Card style={{ padding: 0, gap: 0 }}>
        {rows.map((row, index) => (
          <ListRow key={row.part} first={index === 0} title={row.title} text={row.text} onPress={() => setOpen(row.part)} />
        ))}
      </Card>
      <Card style={{ padding: 0, gap: 0 }}>
        <ListRow first title={t("Privacy policy")} onPress={() => Linking.openURL(`${SITE_URL}/privacy`)} external />
        <ListRow title={t("Terms of use")} onPress={() => Linking.openURL(`${SITE_URL}/terms`)} external />
      </Card>
      <Button label={t("Sign out")} onPress={() => supabase.auth.signOut()} secondary />
    </Page>
  );
}
