import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Back, Button, Card, Label, Muted, Page, Section, Strong, Title } from "../ui";
import { clearNextMatch, loadChecked, loadNextMatch, saveChecked, saveNextMatch, type NextMatch, type Venue } from "../matchDay";
import { ClubSearch, Pill } from "../matchForm";
import type { FootballClub } from "../shared/footballClubs";
import { locale, t } from "../i18n";

/*
 * Match day: set the next match, get reminders, and tick off the
 * checklist for the vest so no recording is lost.
 */

const CHECKLIST: { title: string; items: { id: string; text: string }[] }[] = [
  {
    title: "The evening before",
    items: [
      { id: "charged", text: "Vest fully charged" },
      { id: "phone", text: "Phone charged" },
      { id: "bag", text: "GPS shirt and vest in your sports bag" },
    ],
  },
  {
    title: "Before kick-off",
    items: [
      { id: "on", text: "Vest turned on, outside" },
      { id: "blue", text: "Waited until the light is blue (GPS ready)" },
      { id: "start", text: "Short press: the blue light blinks, the recording runs" },
    ],
  },
  {
    title: "After the match",
    items: [
      { id: "stop", text: "Short press to stop (do not hold the button)" },
      { id: "read", text: "Vest read in the app" },
      { id: "upload", text: "Uploaded as a match, with the match questions" },
    ],
  },
];

const pad = (n: number) => String(n).padStart(2, "0");

export default function MatchDay({ onBack, onVest }: { onBack: () => void; onVest: () => void }) {
  const { c } = useTheme();
  const [match, setMatch] = useState<NextMatch | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [day, setDay] = useState(0);
  const [minutes, setMinutes] = useState(15 * 60);
  const [busy, setBusy] = useState(false);
  const [opponent, setOpponent] = useState<FootballClub | null>(null);
  const [venue, setVenue] = useState<Venue>(null);

  useEffect(() => {
    loadNextMatch().then(setMatch);
    loadChecked().then(setChecked);
  }, []);

  const days = useMemo(
    () =>
      Array.from({ length: 14 }, (_, index) => {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() + index);
        return date;
      }),
    []
  );

  async function save() {
    setBusy(true);
    const at = new Date(days[day]);
    at.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    const saved = await saveNextMatch(at, opponent, venue);
    setMatch(saved);
    setEditing(false);
    setBusy(false);
  }

  // Change the saved match: start from what is saved.
  function edit() {
    if (match) {
      const at = new Date(match.at);
      const start = new Date(at);
      start.setHours(0, 0, 0, 0);
      const index = days.findIndex((date) => date.getTime() === start.getTime());
      setDay(index >= 0 ? index : 0);
      setMinutes(at.getHours() * 60 + at.getMinutes() - ((at.getHours() * 60 + at.getMinutes()) % 15));
      setOpponent(match.opponent ?? null);
      setVenue(match.venue ?? null);
    }
    setEditing(true);
  }

  async function clear() {
    await clearNextMatch(match);
    setMatch(null);
    setChecked([]);
    setOpponent(null);
    setVenue(null);
  }

  function toggle(id: string) {
    const next = checked.includes(id) ? checked.filter((item) => item !== id) : [...checked, id];
    setChecked(next);
    saveChecked(next);
  }

  const dayLabel = (date: Date, index: number) =>
    index === 0 ? t("Today") : index === 1 ? t("Tomorrow") : date.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

  return (
    <Page>
      <Back onPress={onBack} />
      <Title>{t("Match day")}</Title>
      <Muted>{t("Set your next match: we remind you to charge your vest, to wait for the blue light and to read your vest afterwards.")}</Muted>

      <Card>
        <Label>{t("Next match")}</Label>
        {match && !editing ? (
          <>
            <Strong>{new Date(match.at).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}</Strong>
            <Text style={{ fontSize: 15, color: c.ink }}>
              {[
                new Date(match.at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
                match.opponent ? t("against {opponent}", { opponent: match.opponent.name }) : null,
                match.venue === "home" ? t("At home") : match.venue === "away" ? t("Away") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            <Muted>
              {match.reminders
                ? t("Reminders are on: the evening before, before kick-off and after the match.")
                : t("Reminders are off: allow notifications for ATHLETE-XCEL in your phone settings.")}
            </Muted>
            <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
              <Pressable onPress={edit} hitSlop={8}>
                <Text style={{ color: c.green, fontWeight: "800" }}>{t("Change")}</Text>
              </Pressable>
              <Pressable onPress={clear} hitSlop={8}>
                <Text style={{ color: c.muted, fontWeight: "700" }}>{t("Remove")}</Text>
              </Pressable>
            </View>
          </>
        ) : match === undefined ? (
          <Muted>{t("Loading…")}</Muted>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {days.map((date, index) => {
                const on = index === day;
                return (
                  <Pressable
                    key={index}
                    onPress={() => setDay(index)}
                    accessibilityState={{ selected: on }}
                    style={{ borderWidth: 1, borderColor: c.green, backgroundColor: on ? c.green : "transparent", borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 }}
                  >
                    <Text style={{ color: on ? c.onGreen : c.green, fontWeight: "800", fontSize: 13 }}>{dayLabel(date, index)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, alignSelf: "center", marginVertical: 4 }}>
              <Step label="−" onPress={() => setMinutes((m) => (m + 24 * 60 - 15) % (24 * 60))} hint={t("15 minutes earlier")} />
              <Text style={{ fontSize: 30, fontWeight: "900", color: c.ink, minWidth: 100, textAlign: "center" }}>
                {pad(Math.floor(minutes / 60))}:{pad(minutes % 60)}
              </Text>
              <Step label="+" onPress={() => setMinutes((m) => (m + 15) % (24 * 60))} hint={t("15 minutes later")} />
            </View>
            <Muted>{t("Kick-off time")}</Muted>
            <Label>{t("Opponent")}</Label>
            <ClubSearch value={opponent} onChange={setOpponent} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pill on={venue === "home"} label={t("At home")} onPress={() => setVenue(venue === "home" ? null : "home")} />
              <Pill on={venue === "away"} label={t("Away")} onPress={() => setVenue(venue === "away" ? null : "away")} />
            </View>
            <Muted>{t("Optional. We fill this in for you when you upload the match.")}</Muted>
            <Button label={busy ? t("Saving…") : t("Save and remind me")} onPress={save} disabled={busy} />
            {editing && <Button label={t("Cancel")} onPress={() => setEditing(false)} secondary />}
          </>
        )}
      </Card>

      {CHECKLIST.map((group) => (
        <View key={group.title} style={{ gap: 6 }}>
          <Section>{t(group.title)}</Section>
          <Card style={{ padding: 0, gap: 0 }}>
            {group.items.map((item, index) => {
              const on = checked.includes(item.id);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggle(item.id)}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderTopWidth: index ? 1 : 0, borderTopColor: c.line, opacity: pressed ? 0.7 : 1 })}
                >
                  <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? c.green : c.muted, backgroundColor: on ? c.green : "transparent", alignItems: "center", justifyContent: "center" }}>
                    {on && <Text style={{ color: c.onGreen, fontWeight: "900", fontSize: 14, lineHeight: 16 }}>✓</Text>}
                  </View>
                  <Text style={{ flex: 1, fontSize: 15, color: on ? c.muted : c.ink, textDecorationLine: on ? "line-through" : "none" }}>{t(item.text)}</Text>
                </Pressable>
              );
            })}
          </Card>
        </View>
      ))}
      {checked.length > 0 && (
        <Pressable
          onPress={() => {
            setChecked([]);
            saveChecked([]);
          }}
          style={{ alignSelf: "center", padding: 8 }}
        >
          <Text style={{ color: c.muted, fontWeight: "700" }}>{t("Clear the checklist")}</Text>
        </Pressable>
      )}
      <Button label={t("To my vest")} onPress={onVest} secondary />
    </Page>
  );
}

function Step({ label, onPress, hint }: { label: string; onPress: () => void; hint: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: c.green, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ color: c.green, fontSize: 22, fontWeight: "800" }}>{label}</Text>
    </Pressable>
  );
}
