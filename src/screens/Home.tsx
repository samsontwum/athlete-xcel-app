import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { Button, Card, Label, Muted, Page, Stat, Strong, Title, Brand } from "../ui";
import { isTraining, type SessionRow } from "../sessions";
import { loadBattery, type BatteryReading, type MyVest } from "../myVest";
import { loadGoal } from "../goal";
import { goalText, goalValue, type WeeklyGoal } from "../shared/weeklyGoal";
import { useTheme } from "../theme";
import { SITE_URL } from "../supabase";
import { formatDate, locale, t } from "../i18n";

/* Home: your vest and its battery, the goal of the week, your last session. */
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
  const [battery, setBattery] = useState<BatteryReading | null>(null);
  const [goal, setGoal] = useState<{ goal: WeeklyGoal; periodWeeks: number } | null>(null);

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
            {battery && <BatteryLine reading={battery} />}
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

      {isPlayer && goal && <GoalCard goal={goal.goal} turn={goal.periodWeeks > 1} />}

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

/* "Battery 82% · read today 20:41"; a warning when it is low. */
function BatteryLine({ reading }: { reading: BatteryReading }) {
  const { c } = useTheme();
  const low = reading.percent < 30;
  const when = new Date(reading.at);
  const today = new Date().toDateString() === when.toDateString();
  const time = when.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const read = today ? t("read today at {time}", { time }) : t("read on {date}", { date: when.toLocaleDateString(locale, { day: "numeric", month: "short" }) });
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
      <View style={{ width: 26, height: 13, borderRadius: 3, borderWidth: 1.5, borderColor: low ? c.error : c.muted, padding: 1.5 }}>
        <View style={{ width: `${Math.max(6, reading.percent)}%`, height: "100%", borderRadius: 1, backgroundColor: low ? c.error : c.green }} />
      </View>
      <Text style={{ fontSize: 13, color: low ? c.error : c.muted, flexShrink: 1 }}>
        {t("Battery {percent}%", { percent: reading.percent })} · {read}
        {low ? ` · ${t("Charge it before the training.")}` : ""}
      </Text>
    </View>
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
    <Card>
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
