import { credibleSpeed } from "./shared/sessionMath";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "./theme";
import { Card, Choice, Muted, Section, Stat } from "./ui";
import { isTraining, type SessionRow } from "./sessions";
import { formatDate, locale, t } from "./i18n";

/*
 * The season at a glance: every match (or training) of the football
 * season (1 July to 30 June) as bars, how the player changed since the
 * start of the season, and his best sessions.
 */

const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Number(value));
const one = (value: number) => value.toFixed(1).replace(".", locale === "en-GB" ? "." : ",");

/** The season a date belongs to, named by its first year: 2026 = 2026–27. */
function seasonOf(date: string) {
  const [year, month] = date.split("-").map(Number);
  return month >= 7 ? year : year - 1;
}

type Series = { label: string; unit: string; value: (row: SessionRow) => number | null; show: (value: number) => string };

const SERIES: Series[] = [
  { label: "Distance", unit: "km", value: (row) => num(row.distance_km), show: (v) => `${one(v)} km` },
  { label: "Top speed", unit: "km/h", value: (row) => credibleSpeed(row.top_speed_kmh), show: (v) => `${one(v)} km/h` },
  { label: "Sprint distance", unit: "m", value: (row) => (num(row.sprint_distance_km) === null ? null : (num(row.sprint_distance_km) as number) * 1000), show: (v) => `${Math.round(v)} m` },
];

export default function Season({ rows, training, onOpen }: { rows: SessionRow[]; training: boolean; onOpen: (id: number) => void }) {
  const { c } = useTheme();
  const chosen = useMemo(() => rows.filter((row) => row.match_date && isTraining(row) === training), [rows, training]);
  const seasons = useMemo(() => [...new Set(chosen.map((row) => seasonOf(row.match_date as string)))].sort((a, b) => b - a), [chosen]);
  const [picked, setPicked] = useState<number | null>(null);
  const season = picked ?? seasons[0] ?? seasonOf(new Date().toISOString().slice(0, 10));
  const list = useMemo(
    () => chosen.filter((row) => seasonOf(row.match_date as string) === season).sort((a, b) => String(a.match_date).localeCompare(String(b.match_date))),
    [chosen, season]
  );

  const totalKm = list.reduce((sum, row) => sum + (num(row.distance_km) ?? 0), 0);
  const speeds = list.map((row) => credibleSpeed(row.top_speed_kmh) ?? 0);
  const bestSpeed = speeds.length ? Math.max(...speeds) : 0;
  const most = list.reduce<SessionRow | null>((best, row) => ((num(row.distance_km) ?? 0) > (num(best?.distance_km) ?? -1) ? row : best), null);
  const fastest = list.reduce<SessionRow | null>((best, row) => ((credibleSpeed(row.top_speed_kmh) ?? 0) > (credibleSpeed(best?.top_speed_kmh) ?? -1) ? row : best), null);

  return (
    <>
      {seasons.length > 1 && (
        <Choice
          options={seasons.slice(0, 3).map((year) => ({ value: String(year), label: `${year}–${String(year + 1).slice(2)}` }))}
          value={String(season)}
          onChange={(value) => setPicked(Number(value))}
        />
      )}
      <Text style={{ fontSize: 13, color: c.muted }}>{t("Season {season}", { season: `${season}–${String(season + 1).slice(2)}` })}</Text>
      {list.length === 0 ? (
        <Muted>{training ? t("No trainings this season yet.") : t("No matches this season yet.")}</Muted>
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label={training ? t("Trainings") : t("Matches")} value={String(list.length)} />
            <Stat label={t("Distance")} value={one(totalKm)} unit="km" />
            <Stat label={t("Per session")} value={one(totalKm / list.length)} unit="km" />
            <Stat label={t("Top speed")} value={bestSpeed ? one(bestSpeed) : "–"} unit="km/h" />
          </View>

          {list.length >= 4 && <Trend list={list} />}

          {SERIES.map((series) => (
            <View key={series.label} style={{ gap: 6 }}>
              <Section>{t(series.label)}</Section>
              <Bars list={list} series={series} onOpen={onOpen} />
            </View>
          ))}

          <Section>{training ? t("Best trainings") : t("Best matches")}</Section>
          <Card style={{ padding: 0, gap: 0 }}>
            {most && <BestRow title={t("Most distance")} row={most} value={`${one(num(most.distance_km) ?? 0)} km`} onOpen={onOpen} />}
            {fastest && <BestRow title={t("Fastest")} row={fastest} value={`${one(credibleSpeed(fastest.top_speed_kmh) ?? 0)} km/h`} onOpen={onOpen} border />}
          </Card>
          <Muted>{t("Tap a bar to open that session.")}</Muted>
        </>
      )}
    </>
  );
}

/* One bar per session, oldest on the left. */
function Bars({ list, series, onOpen }: { list: SessionRow[]; series: Series; onOpen: (id: number) => void }) {
  const { c } = useTheme();
  const values = list.map((row) => series.value(row));
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const last = values[values.length - 1];
  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 12, color: c.muted }}>{t("Highest: {value}", { value: series.show(max) })}</Text>
        {last !== null && last !== undefined && <Text style={{ fontSize: 12, color: c.muted }}>{t("Last: {value}", { value: series.show(last) })}</Text>}
      </View>
      <View style={{ height: 96, flexDirection: "row", alignItems: "flex-end", gap: list.length > 24 ? 1 : 3 }}>
        {list.map((row, index) => {
          const value = values[index];
          return (
            <Pressable
              key={row.id}
              accessibilityLabel={`${formatDate(row.match_date, { day: "numeric", month: "short" })}: ${value === null ? "–" : series.show(value)}`}
              onPress={() => onOpen(row.id)}
              style={{ flex: 1, height: "100%", justifyContent: "flex-end" }}
            >
              <View style={{ height: `${value ? Math.max(3, (value / max) * 100) : 2}%`, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: index === list.length - 1 ? c.gold : c.green }} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 11, color: c.muted }}>{formatDate(list[0].match_date, { day: "numeric", month: "short" })}</Text>
        <Text style={{ fontSize: 11, color: c.muted }}>{formatDate(list[list.length - 1].match_date, { day: "numeric", month: "short" })}</Text>
      </View>
    </Card>
  );
}

/* First half of the season against the second half: did the player get better? */
function Trend({ list }: { list: SessionRow[] }) {
  const { c } = useTheme();
  const half = Math.floor(list.length / 2);
  const average = (rows: SessionRow[], pick: (row: SessionRow) => number | null) => {
    const values = rows.map(pick).filter((v): v is number => v !== null && v > 0);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const lines = [
    { label: t("Distance per session"), pick: (row: SessionRow) => num(row.distance_km), show: (v: number) => `${one(Math.abs(v))} km` },
    { label: t("Top speed"), pick: (row: SessionRow) => credibleSpeed(row.top_speed_kmh), show: (v: number) => `${one(Math.abs(v))} km/h` },
  ]
    .map((line) => {
      const before = average(list.slice(0, half), line.pick);
      const after = average(list.slice(half), line.pick);
      return before !== null && after !== null ? { ...line, diff: after - before } : null;
    })
    .filter((line): line is NonNullable<typeof line> => line !== null);
  if (!lines.length) return null;
  return (
    <Card>
      <Text style={{ fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: c.green, textTransform: "uppercase" }}>{t("Since the start of the season")}</Text>
      {lines.map((line) => (
        <View key={line.label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 14, color: c.ink }}>{line.label}</Text>
          <Text style={{ fontSize: 15, fontWeight: "900", color: line.diff >= 0 ? c.green : c.gold }}>
            {line.diff >= 0 ? "▲" : "▼"} {line.show(line.diff)}
          </Text>
        </View>
      ))}
      <Muted>{t("Your recent sessions compared with your first sessions of this season.")}</Muted>
    </Card>
  );
}

function BestRow({ title, row, value, onOpen, border }: { title: string; row: SessionRow; value: string; onOpen: (id: number) => void; border?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onOpen(row.id)}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: border ? 1 : 0, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 12, fontWeight: "800", color: c.muted, textTransform: "uppercase", letterSpacing: 1 }}>{title}</Text>
        <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>
          {formatDate(row.match_date, { weekday: "short", day: "numeric", month: "short" })}
          {row.opponent ? ` · ${t("against {opponent}", { opponent: row.opponent })}` : ""}
        </Text>
      </View>
      <Text style={{ fontSize: 16, fontWeight: "900", color: c.green }}>{value}</Text>
      <Text style={{ fontSize: 20, color: c.muted }}>›</Text>
    </Pressable>
  );
}
