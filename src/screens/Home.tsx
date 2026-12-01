import { Linking, View } from "react-native";
import { Button, Card, Label, Muted, Page, Stat, Strong, Title, Brand } from "../ui";
import { isTraining, type SessionRow } from "../sessions";
import type { MyVest } from "../myVest";
import { SITE_URL } from "../supabase";
import { formatDate, locale, t } from "../i18n";

/* Home: your vest, your last session and a way to the full analysis. */
export default function Home({
  isPlayer,
  onCheckIn,
  name,
  myVest,
  rows,
  onReadVest,
  onFindVest,
}: {
  isPlayer: boolean;
  onCheckIn: () => void;
  name: string;
  myVest: MyVest | null;
  rows: SessionRow[] | null;
  onReadVest: () => void;
  onFindVest: () => void;
}) {
  const last = rows?.[0] ?? null;
  const one = (value: number | null) => (value === null ? "–" : Number(value).toFixed(1).replace(".", locale === "en-GB" ? "." : ","));

  return (
    <Page>
      <Brand />
      <Title>{name ? t("Hello {name}", { name }) : "ATHLETE-XCEL"}</Title>

      <Card>
        <Label>{t("My vest")}</Label>
        {myVest ? (
          <>
            <Strong>{myVest.nickname || myVest.code}</Strong>
            {!!myVest.nickname && <Muted>{myVest.code}</Muted>}
            <Muted>{t("Start or stop a recording, or read the sessions.")}</Muted>
            <Button label={t("Go to my vest")} onPress={onReadVest} />
          </>
        ) : (
          <>
            <Muted>{t("No vest linked yet. Search for your vest and choose it.")}</Muted>
            <Button label={t("Search for vests")} onPress={onFindVest} />
          </>
        )}
      </Card>

      {isPlayer && (
        <Card onPress={onCheckIn}>
          <Label>{t("Daily check-in")}</Label>
          <Strong>{t("How do you feel today?")}</Strong>
          <Muted>{t("4 quick questions · 20 seconds")}</Muted>
        </Card>
      )}

      <Card>
        <Label>{t("Last session")}</Label>
        {!last ? (
          <Muted>{rows === null ? t("Loading…") : t("No sessions yet")}</Muted>
        ) : (
          <>
            <Strong>
              {formatDate(last.match_date, { weekday: "long", day: "numeric", month: "long" })} · {isTraining(last) ? t("Training") : t("Match")}
            </Strong>
            {!!last.opponent && <Muted>{t("against {opponent}", { opponent: last.opponent })}</Muted>}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 6 }}>
              <Stat label={t("Distance")} value={one(last.distance_km)} unit="km" />
              <Stat label={t("Top speed")} value={one(last.top_speed_kmh)} unit="km/h" />
              <Stat label={t("Minutes")} value={last.minutes_played === null ? "–" : String(last.minutes_played)} />
              <Stat label={t("Sprint distance")} value={last.sprint_distance_km === null ? "–" : Number(last.sprint_distance_km).toFixed(2)} unit="km" />
            </View>
            <Button
              label={t("Full analysis on the platform")}
              onPress={() => Linking.openURL(`${SITE_URL}/player/session?id=${last.id}`)}
              secondary
            />
          </>
        )}
      </Card>
    </Page>
  );
}
