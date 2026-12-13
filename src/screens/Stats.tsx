import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Busy, Card, Choice, ErrorText, Muted, Page, Section, Stat, Title } from "../ui";
import { inPeriod, isTraining, perMonth, summary, type Kind, type Period, type SessionRow } from "../sessions";
import { formatDate, locale, t } from "../i18n";
import Season from "../season";
import { MetricSheet } from "../improveParts";
import { levelOf } from "../improve";
import { ownAverage, type MetricKey } from "../metricInfo";

/*
 * Statistics in two calm parts: the numbers (this month, this year, all
 * time, with kilometres per month) and the list of sessions, matches and
 * trainings apart. Records and medals live in Awards.
 */
type Part = "numbers" | "season" | "sessions";

export default function Stats({
  rows,
  error,
  onOpen,
  dateOfBirth,
}: {
  rows: SessionRow[] | null;
  error: string;
  onOpen: (id: number) => void;
  dateOfBirth: string | null;
}) {
  const [part, setPart] = useState<Part>("numbers");
  const [kind, setKind] = useState<Kind>("match");
  const chosen = useMemo(() => (rows ?? []).filter((row) => (kind === "training") === isTraining(row)), [rows, kind]);

  return (
    <Page>
      <Title>{t("Statistics")}</Title>
      <Choice<Part>
        options={[
          { value: "numbers", label: t("Numbers") },
          { value: "season", label: t("Season") },
          { value: "sessions", label: t("Sessions") },
        ]}
        value={part}
        onChange={setPart}
      />
      <KindSwitch kind={kind} onChange={setKind} />
      {!!error && <ErrorText>{error}</ErrorText>}
      {rows === null && !error && <Busy text={t("Loading…")} />}
      {rows && part === "numbers" && <Numbers chosen={chosen} kind={kind} dateOfBirth={dateOfBirth} />}
      {rows && part === "season" && <Season rows={rows} training={kind === "training"} onOpen={onOpen} />}
      {rows && part === "sessions" && <List chosen={chosen} onOpen={onOpen} />}
    </Page>
  );
}

/* Matches or trainings, as a quiet text switch under the main choice. */
function KindSwitch({ kind, onChange }: { kind: Kind; onChange: (kind: Kind) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 18, paddingHorizontal: 4 }}>
      {(["match", "training"] as const).map((value) => {
        const on = value === kind;
        return (
          <Text
            key={value}
            onPress={() => onChange(value)}
            style={{ fontSize: 15, fontWeight: on ? "900" : "600", color: on ? c.ink : c.muted, paddingVertical: 4, borderBottomWidth: 2, borderBottomColor: on ? c.green : "transparent" }}
          >
            {value === "match" ? t("Matches") : t("Trainings")}
          </Text>
        );
      })}
    </View>
  );
}

const one = (value: number) => value.toFixed(1).replace(".", locale === "en-GB" ? "." : ",");

/* A metric with its unit, for the explanation sheet. */
export function showMetric(metric: MetricKey, value: number | null) {
  if (value === null) return null;
  switch (metric) {
    case "top_speed":
      return `${one(value)} km/h`;
    case "minutes":
      return `${Math.round(value)} min`;
    case "accelerations":
    case "decelerations":
      return String(Math.round(value));
    case "sprint_distance":
      return `${Math.round(value * 1000)} m`;
    case "metres_per_minute":
      return `${Math.round(value)} m/min`;
    default:
      return `${one(value)} km`;
  }
}

function Numbers({ chosen, kind, dateOfBirth }: { chosen: SessionRow[]; kind: Kind; dateOfBirth: string | null }) {
  const { c } = useTheme();
  const [period, setPeriod] = useState<Period>("month");
  const [info, setInfo] = useState<{ metric: MetricKey; value?: string } | null>(null);
  const numbers = useMemo(() => summary(chosen.filter((row) => inPeriod(row, period))), [chosen, period]);
  const months = useMemo(() => perMonth(chosen), [chosen]);
  const maxKm = Math.max(1, ...months.map((m) => m.km));
  return (
    <>
      <Choice
        options={[
          { value: "month", label: t("This month") },
          { value: "year", label: t("This year") },
          { value: "all", label: t("All time") },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Stat label={kind === "match" ? t("Matches") : t("Trainings")} value={String(numbers.sessions)} />
        <Stat label={t("Minutes")} value={String(Math.round(numbers.minutes))} onInfo={() => setInfo({ metric: "minutes" })} />
        <Stat label={t("Distance")} value={one(numbers.km)} unit="km" onInfo={() => setInfo({ metric: "distance" })} />
        <Stat label={t("Per session")} value={one(numbers.kmPerSession)} unit="km" onInfo={() => setInfo({ metric: "distance", value: `${one(numbers.kmPerSession)} km` })} />
        <Stat label={t("High intensity")} value={one(numbers.highIntensityKm)} unit="km" onInfo={() => setInfo({ metric: "high_intensity" })} />
        <Stat
          label={t("Top speed")}
          value={numbers.topSpeed ? one(numbers.topSpeed.value) : "–"}
          unit="km/h"
          onInfo={() => setInfo({ metric: "top_speed", value: numbers.topSpeed ? `${one(numbers.topSpeed.value)} km/h` : undefined })}
        />
      </View>
      <MetricSheet
        metric={info?.metric ?? null}
        value={info?.value}
        average={info ? showMetric(info.metric, ownAverage(chosen, info.metric, kind === "training")) : null}
        level={levelOf(dateOfBirth)}
        onClose={() => setInfo(null)}
      />

      <Section>{t("Kilometres per month")}</Section>
      <Card>
        {months.map((month) => {
          const [year, m] = month.key.split("-").map(Number);
          return (
            <View key={month.key} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 3 }}>
              <Text style={{ width: 52, fontSize: 12, color: c.muted }}>{new Date(year, m - 1, 1).toLocaleDateString(locale, { month: "short" })}</Text>
              <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: c.line, overflow: "hidden" }}>
                <View style={{ width: `${(month.km / maxKm) * 100}%`, height: 12, backgroundColor: c.green }} />
              </View>
              <Text style={{ width: 64, textAlign: "right", fontSize: 12, fontWeight: "700", color: c.ink }}>{one(month.km)} km</Text>
            </View>
          );
        })}
      </Card>
      <Muted>{t("Only data from the GPS vest counts.")}</Muted>
    </>
  );
}

/* Every session, newest first, under a heading per month. */
function List({ chosen, onOpen }: { chosen: SessionRow[]; onOpen: (id: number) => void }) {
  const { c } = useTheme();
  const groups = useMemo(() => {
    const map = new Map<string, SessionRow[]>();
    for (const row of chosen) {
      const key = row.match_date?.slice(0, 7) ?? "";
      map.set(key, [...(map.get(key) ?? []), row]);
    }
    return [...map.entries()];
  }, [chosen]);

  if (!chosen.length) return <Muted>{t("No sessions yet")}</Muted>;
  return (
    <>
      {groups.map(([month, list]) => {
        const [year, m] = month.split("-").map(Number);
        return (
          <View key={month} style={{ gap: 8 }}>
            <Text style={{ fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: c.muted, textTransform: "uppercase", marginTop: 6 }}>
              {month ? new Date(year, m - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" }) : t("No date")}
            </Text>
            <Card style={{ padding: 0, gap: 0 }}>
              {list.map((row, index) => (
                <Pressable
                  key={row.id}
                  onPress={() => onOpen(row.id)}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: index ? 1 : 0, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>
                      {formatDate(row.match_date, { weekday: "short", day: "numeric", month: "short" })}
                      {row.opponent ? ` · ${t("against {opponent}", { opponent: row.opponent })}` : ""}
                    </Text>
                    <Text style={{ fontSize: 13, color: c.muted }}>
                      {[
                        row.distance_km !== null ? `${one(Number(row.distance_km))} km` : null,
                        row.top_speed_kmh !== null ? `${one(Number(row.top_speed_kmh))} km/h` : null,
                        row.minutes_played ? `${row.minutes_played} min` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 20, color: c.muted }}>›</Text>
                </Pressable>
              ))}
            </Card>
          </View>
        );
      })}
    </>
  );
}
