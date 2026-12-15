import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Card, Label, Muted, Page, Strong } from "../ui";
import { isTraining, type SessionRow } from "../sessions";
import { loadBattery, type BatteryReading, type MyVest } from "../myVest";
import { loadGoal } from "../goal";
import { goalText, goalValue, type WeeklyGoal } from "../shared/weeklyGoal";
import { calculateStreak } from "../shared/awards";
import { Icon, PopMenu, RoundButton, type MenuItem } from "../nav";
import { loadNextMatch, type NextMatch } from "../matchDay";
import { AREA_TEXTS, playerFocus } from "../improve";
import { useTheme } from "../theme";
import { formatDate, locale, t } from "../i18n";

/*
 * Home in the new style: round buttons at the top (your initial opens the
 * account menu, + the quick actions), two soft colour tiles, the goal of
 * the week, the daily check-in and your last sessions.
 */
export type HomeAction = "vest" | "record" | "field" | "checkin" | "passport" | "fields" | "settings" | "signout" | "awards" | "improve" | "matchday";

export default function Home({
  isPlayer,
  name,
  fullName,
  club,
  myVest,
  rows,
  dateOfBirth,
  onAction,
  onOpenSession,
}: {
  isPlayer: boolean;
  name: string;
  fullName: string;
  club: string | null;
  myVest: MyVest | null;
  rows: SessionRow[] | null;
  dateOfBirth: string | null;
  onAction: (action: HomeAction) => void;
  onOpenSession: (id: number) => void;
}) {
  const { c, dark } = useTheme();
  const [battery, setBattery] = useState<BatteryReading | null>(null);
  const [goal, setGoal] = useState<{ goal: WeeklyGoal; periodWeeks: number } | null>(null);
  const [menu, setMenu] = useState<"account" | "quick" | null>(null);
  const [next, setNext] = useState<NextMatch | null>(null);
  // Reload the next match whenever Home shows again (it may have changed on the match day screen).
  useEffect(() => {
    loadNextMatch().then(setNext);
  }, []);
  const focus = useMemo(() => (isPlayer && rows ? playerFocus(rows, dateOfBirth) : null), [isPlayer, rows, dateOfBirth]);
  const work = focus?.find((item) => item.ratio < 0.95) ?? null;

  useEffect(() => {
    if (myVest) loadBattery(myVest.id).then(setBattery);
    else setBattery(null);
  }, [myVest]);

  useEffect(() => {
    if (!isPlayer || !rows) return;
    loadGoal(rows)
      .then(setGoal)
      .catch(() => setGoal(null));
  }, [isPlayer, rows]);

  const streak = useMemo(() => calculateStreak(rows ?? [], new Date(), goal?.periodWeeks ?? 1), [rows, goal]);
  const latest = (rows ?? []).slice(0, 3);
  const one = (value: number | null) => (value === null ? "–" : Number(value).toFixed(1).replace(".", locale === "en-GB" ? "." : ","));
  const initial = (fullName.trim()[0] ?? "?").toUpperCase();

  const quick: MenuItem[] = [
    { heading: t("Vest") },
    { icon: "record", label: t("Start or stop a recording"), onPress: () => onAction("record") },
    { icon: "download", label: t("Read my vest"), onPress: () => onAction("vest") },
    "line",
    { heading: t("Add") },
    { icon: "map", label: t("Mark a field"), onPress: () => onAction("field") },
    ...(isPlayer ? [{ icon: "heart" as const, label: t("Today's check-in"), onPress: () => onAction("checkin") }] : []),
    { icon: "calendar", label: t("Match day"), onPress: () => onAction("matchday") },
    ...(isPlayer ? [{ icon: "bolt" as const, label: t("Extra training"), onPress: () => onAction("improve") }] : []),
  ];
  const account: MenuItem[] = [
    ...(isPlayer ? [{ icon: "user" as const, label: t("My player passport"), onPress: () => onAction("passport") }] : []),
    { icon: "field", label: t("My fields"), onPress: () => onAction("fields") },
    { icon: "vest", label: t("My vest"), onPress: () => onAction("vest") },
    "line",
    { icon: "gear", label: t("Settings"), onPress: () => onAction("settings") },
    { icon: "power", label: t("Sign out"), onPress: () => onAction("signout"), danger: true },
  ];

  return (
    <Page>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
        <RoundButton label={t("Menu: account, fields, settings")} onPress={() => setMenu("account")} tint>
          <Text style={{ fontSize: 19, fontWeight: "900", color: c.green }}>{initial}</Text>
        </RoundButton>
        <View style={{ flex: 1 }} />
        <RoundButton label={t("Quick: record, read, field, check-in")} onPress={() => setMenu("quick")}>
          <Icon name="plus" size={24} color={c.ink} />
        </RoundButton>
      </View>
      <Text style={{ fontSize: 30, fontWeight: "900", color: c.ink, marginTop: 6, marginBottom: 2 }}>{name ? t("Hello {name}", { name }) : "ATHLETE-XCEL"}</Text>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <Tile
          value={myVest ? (battery ? `${battery.percent}%` : "–") : "+"}
          label={myVest ? t("My vest") : t("Link your vest")}
          note={myVest && battery && battery.percent < 30 ? t("Charge it before the training.") : undefined}
          bg={dark ? "#1f3a2b" : "#d8f5e3"}
          line={dark ? "#2f6b48" : "#73cf98"}
          onPress={() => onAction("vest")}
        />
        <Tile
          value={String(streak.current)}
          label={streak.periodWeeks > 1 ? (streak.current === 1 ? t("turn in a row") : t("turns in a row")) : streak.current === 1 ? t("week in a row") : t("weeks in a row")}
          bg={dark ? "#3a3320" : "#fbeec7"}
          line={dark ? "#6b5a2a" : "#f0c75a"}
          onPress={() => onAction("awards")}
        />
      </View>

      {isPlayer && goal && <GoalCard goal={goal.goal} turn={goal.periodWeeks > 1} />}

      {isPlayer && (
        <Card onPress={() => onAction("checkin")} style={{ borderRadius: 24, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Label>{t("Daily check-in")}</Label>
            <Strong>{t("How do you feel today?")}</Strong>
            <Muted>{t("4 quick questions · 20 seconds")}</Muted>
          </View>
          <Text style={{ fontSize: 22, color: c.green, fontWeight: "800" }}>›</Text>
        </Card>
      )}

      <Card onPress={() => onAction("matchday")} style={{ borderRadius: 24, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon name="calendar" size={26} color={c.green} />
        <View style={{ flex: 1, gap: 2 }}>
          <Label>{t("Match day")}</Label>
          {next ? (
            <>
              <Strong>{matchWhen(next.at)}</Strong>
              {next.opponent && <Text style={{ fontSize: 14, color: c.ink }}>{t("against {opponent}", { opponent: next.opponent.name })}</Text>}
              <Muted>{t("Your checklist for the vest")}</Muted>
            </>
          ) : (
            <>
              <Strong>{t("When is your next match?")}</Strong>
              <Muted>{t("Checklist and a reminder the evening before")}</Muted>
            </>
          )}
        </View>
        <Text style={{ fontSize: 22, color: c.green, fontWeight: "800" }}>›</Text>
      </Card>

      {isPlayer && rows && rows.length > 0 && (
        <Card onPress={() => onAction("improve")} style={{ borderRadius: 24, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Icon name="bolt" size={26} color={c.gold} />
          <View style={{ flex: 1, gap: 2 }}>
            <Label>{t("Exercises for you")}</Label>
            <Strong>{work ? t(AREA_TEXTS[work.area].workOn) : t("Exercises to get better")}</Strong>
            <Muted>{work ? t("Based on your last matches") : t("Speed, endurance, sprints and starts")}</Muted>
          </View>
          <Text style={{ fontSize: 22, color: c.green, fontWeight: "800" }}>›</Text>
        </Card>
      )}

      <Text style={{ fontSize: 17, fontWeight: "800", color: c.ink, marginTop: 6 }}>{t("Last sessions")}</Text>
      {latest.length === 0 ? (
        <Muted>{rows === null ? t("Loading…") : t("No sessions yet")}</Muted>
      ) : (
        <View style={{ backgroundColor: dark ? c.card : "#f2f0ea", borderRadius: 24, overflow: "hidden" }}>
          {latest.map((row, index) => (
            <Pressable
              key={row.id}
              onPress={() => onOpenSession(row.id)}
              style={({ pressed }) => ({ paddingHorizontal: 18, paddingVertical: 14, gap: 4, borderTopWidth: index ? 1 : 0, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Text style={{ flex: 1, fontSize: 13, fontWeight: "600", color: c.muted }}>
                  {isTraining(row) ? t("Training") : t("Match")}
                  {row.opponent ? ` · ${t("against {opponent}", { opponent: row.opponent })}` : ""}
                </Text>
                <Text style={{ fontSize: 13, color: c.muted }}>{formatDate(row.match_date, { day: "numeric", month: "short" })}</Text>
              </View>
              <Text style={{ fontSize: 17, fontWeight: "800", color: c.ink }}>
                {[row.distance_km !== null ? `${one(row.distance_km)} km` : null, row.top_speed_kmh !== null ? `${one(row.top_speed_kmh)} km/h` : null, row.minutes_played ? `${row.minutes_played} min` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <PopMenu visible={menu === "quick"} side="right" items={quick} onClose={() => setMenu(null)} />
      <PopMenu
        visible={menu === "account"}
        side="left"
        items={account}
        onClose={() => setMenu(null)}
        header={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 22, paddingTop: 8, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.line, marginBottom: 6 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: dark ? "#1f3a2b" : "#e6f2ea", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 17, fontWeight: "900", color: c.green }}>{initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Strong>{fullName || name}</Strong>
              {!!club && <Muted>{club}</Muted>}
            </View>
          </View>
        }
      />
    </Page>
  );
}

/* A soft colour tile with a big number and a curly line, as in the new design. */
function Tile({ value, label, note, bg, line, onPress }: { value: string; label: string; note?: string; bg: string; line: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, height: 132, borderRadius: 24, backgroundColor: bg, padding: 18, justifyContent: "flex-end", overflow: "hidden", opacity: pressed ? 0.8 : 1 })}
    >
      <Svg width={120} height={110} viewBox="0 0 120 110" style={{ position: "absolute", right: -6, top: -8 }}>
        <Path d="M20 0c10 18 40 12 46 30s-30 22-20 40 46 6 60 24" fill="none" stroke={line} strokeWidth={9} strokeLinecap="round" />
      </Svg>
      <Text style={{ fontSize: 38, fontWeight: "800", color: c.ink }}>{value}</Text>
      <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "600", color: c.ink, marginTop: 4 }}>
        {label}
      </Text>
      {!!note && (
        <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "700", color: c.error, marginTop: 2 }}>
          {note}
        </Text>
      )}
    </Pressable>
  );
}

/* The goal of the week, as on the player home page of the website. */
function GoalCard({ goal, turn }: { goal: WeeklyGoal; turn: boolean }) {
  const { c } = useTheme();
  const notes = [
    goal.metric === "sessions" && goal.done
      ? null
      : goal.best !== null && goal.metric !== "sessions"
        ? turn
          ? t("Best this turn: {value}", { value: goalValue(goal.metric, goal.best) })
          : t("Best this week: {value}", { value: goalValue(goal.metric, goal.best) })
        : turn
          ? t("No session yet this turn")
          : t("No session yet this week"),
    goal.fromScout ? t("On the way to a scout's prediction") : goal.metric === "sessions" ? null : t("A small step above your recent sessions"),
    goal.history.played > 0 ? t("Reached {done} of the last 4", { done: goal.history.done }) : null,
  ].filter(Boolean);
  return (
    <Card style={{ borderRadius: 24 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Label>{turn ? t("GOAL THIS TURN") : t("GOAL THIS WEEK")}</Label>
          <Strong>{goalText(goal)}</Strong>
        </View>
        {goal.done && (
          <View style={{ backgroundColor: c.green, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: c.onGreen, fontWeight: "900", fontSize: 12 }}>{t("Reached ✓")}</Text>
          </View>
        )}
      </View>
      {!goal.done && goal.metric !== "sessions" && (
        <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: "hidden", marginTop: 4 }}>
          <View style={{ width: `${Math.round(goal.progress * 100)}%`, height: "100%", borderRadius: 4, backgroundColor: c.green }} />
        </View>
      )}
      {notes.length > 0 && <Muted>{notes.join(" · ")}</Muted>}
    </Card>
  );
}

/* "Saturday 19 December · 15:00", or "Tomorrow · 15:00". */
function matchWhen(iso: string) {
  const at = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime() - today.getTime()) / 86400000);
  const time = at.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = days === 0 ? t("Today") : days === 1 ? t("Tomorrow") : at.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${day} · ${time}`;
}
