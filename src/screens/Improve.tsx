import { useMemo } from "react";
import { Text, View } from "react-native";
import { useTheme } from "../theme";
import { Back, Card, Label, Muted, Page, Section, Title } from "../ui";
import { AREA_TEXTS, AREAS, levelOf, playerFocus, type Focus } from "../improve";
import { AreaExercises, SafetyNotes } from "../improveParts";
import type { SessionRow } from "../sessions";
import { locale, t } from "../i18n";

/*
 * Exercises to get better. When the player has at least two recent
 * matches, his own numbers decide which areas come first.
 */

const one = (value: number, digits = 1) => value.toFixed(digits).replace(".", locale === "en-GB" ? "." : ",");

export function focusValue(focus: Focus) {
  switch (focus.area) {
    case "speed":
      return `${one(focus.value)} km/h`;
    case "endurance":
      return t("{value} km per 90 min", { value: one(focus.value) });
    case "repeated_sprints":
      return t("{value} m per 90 min", { value: Math.round(focus.value * 1000) });
    default:
      return t("{value} per 90 min", { value: Math.round(focus.value) });
  }
}

export function typicalValue(focus: Focus) {
  return focusValue({ ...focus, value: focus.typical });
}

export default function Improve({ rows, dateOfBirth, onBack }: { rows: SessionRow[] | null; dateOfBirth: string | null; onBack: () => void }) {
  const { c } = useTheme();
  const level = levelOf(dateOfBirth);
  const focus = useMemo(() => (rows ? playerFocus(rows, dateOfBirth) : null), [rows, dateOfBirth]);
  const work = (focus ?? []).filter((item) => item.ratio < 0.95).slice(0, 2);
  const strong = (focus ?? []).filter((item) => item.ratio >= 1);
  const order = [...work.map((item) => item.area), ...AREAS.filter((area) => !work.some((item) => item.area === area))];

  return (
    <Page>
      <Back onPress={onBack} />
      <Title>{t("Get better")}</Title>
      <Muted>{t("Exercises you can do on your own or with a friend, matched to your age.")}</Muted>

      {focus ? (
        <Card>
          <Label>{t("Your points to work on")}</Label>
          {work.length === 0 ? (
            <Muted>{t("In your recent matches you are at or above what is typical for your age everywhere. Keep it up!")}</Muted>
          ) : (
            work.map((item) => <FocusRow key={item.area} focus={item} />)
          )}
          {strong.length > 0 && (
            <Text style={{ fontSize: 13, color: c.muted, marginTop: 4 }}>
              {t("Strong: {areas}", { areas: strong.map((item) => t(AREA_TEXTS[item.area].title)).join(", ") })}
            </Text>
          )}
          <Muted>{t("From your matches of the last weeks, compared with what is typical for your age group.")}</Muted>
        </Card>
      ) : (
        <Card>
          <Muted>{t("Upload at least two matches and we show your own points to work on. Below you already find all exercises.")}</Muted>
        </Card>
      )}

      {order.map((area) => (
        <View key={area} style={{ gap: 4 }}>
          <Section>{t(AREA_TEXTS[area].title)}</Section>
          <Card>
            <AreaExercises area={area} level={level} />
          </Card>
        </View>
      ))}
      <SafetyNotes />
    </Page>
  );
}

function FocusRow({ focus }: { focus: Focus }) {
  const { c } = useTheme();
  const share = Math.max(0.05, Math.min(1, focus.ratio));
  return (
    <View style={{ gap: 4, paddingVertical: 4 }}>
      <Text style={{ fontSize: 16, fontWeight: "800", color: c.ink }}>{t(AREA_TEXTS[focus.area].title)}</Text>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: "hidden" }}>
        <View style={{ width: `${share * 100}%`, height: 8, borderRadius: 4, backgroundColor: c.gold }} />
      </View>
      <Text style={{ fontSize: 13, color: c.muted }}>
        {t("You: {value} · typical for your age: {typical}", { value: focusValue(focus), typical: typicalValue(focus) })}
      </Text>
    </View>
  );
}
