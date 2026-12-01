import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useTheme } from "../theme";
import { Busy, Card, Choice, ErrorText, Label, Muted, Page, Section, Stat, Strong, Title } from "../ui";
import { inPeriod, isTraining, perMonth, summary, type Kind, type Period, type SessionRow } from "../sessions";
import { formatDate, locale, t } from "../i18n";

/*
 * Personal statistics, as in the Action Tracer app: this month, this
 * year and all time, matches and trainings apart, with personal records
 * and kilometres per month.
 */
export default function Stats({ rows, error, onOpen }: { rows: SessionRow[] | null; error: string; onOpen: (id: number) => void }) {
  const { c } = useTheme();
  const [period, setPeriod] = useState<Period>("month");
  const [kind, setKind] = useState<Kind>("match");

  const chosen = useMemo(() => (rows ?? []).filter((row) => (kind === "training") === isTraining(row)), [rows, kind]);
  const numbers = useMemo(() => summary(chosen.filter((row) => inPeriod(row, period))), [chosen, period]);
  const records = useMemo(() => summary(chosen), [chosen]);
  const months = useMemo(() => perMonth(chosen), [chosen]);
  const list = useMemo(() => chosen.filter((row) => inPeriod(row, period)).slice(0, 40), [chosen, period]);
  const maxKm = Math.max(1, ...months.map((m) => m.km));
  const one = (value: number) => value.toFixed(1).replace(".", locale === "en-GB" ? "." : ",");

  return (
    <Page>
      <Title>{t("My statistics")}</Title>
      <Choice
        options={[
          { value: "match", label: t("Matches") },
          { value: "training", label: t("Trainings") },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Choice
        options={[
          { value: "month", label: t("This month") },
          { value: "year", label: t("This year") },
          { value: "all", label: t("All time") },
        ]}
        value={period}
        onChange={setPeriod}
      />
      {!!error && <ErrorText>{error}</ErrorText>}
      {rows === null && !error && <Busy text={t("Loading…")} />}
      {rows && (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label={kind === "match" ? t("Matches") : t("Trainings")} value={String(numbers.sessions)} />
            <Stat label={t("Minutes")} value={String(Math.round(numbers.minutes))} />
            <Stat label={t("Distance")} value={one(numbers.km)} unit="km" />
            <Stat label={t("Per session")} value={one(numbers.kmPerSession)} unit="km" />
            <Stat label={t("High intensity")} value={one(numbers.highIntensityKm)} unit="km" />
            <Stat label={t("Top speed")} value={numbers.topSpeed ? one(numbers.topSpeed.value) : "–"} unit="km/h" />
          </View>

          <Section>{kind === "match" ? t("My matches") : t("My trainings")}</Section>
          {list.length === 0 && <Muted>{t("No sessions yet")}</Muted>}
          {list.map((row) => (
            <Card key={row.id} onPress={() => onOpen(row.id)}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Strong>{formatDate(row.match_date, { weekday: "short", day: "numeric", month: "short" })}</Strong>
                  <Muted>
                    {[
                      row.distance_km !== null ? `${one(Number(row.distance_km))} km` : null,
                      row.top_speed_kmh !== null ? `${one(Number(row.top_speed_kmh))} km/h` : null,
                      row.minutes_played ? `${row.minutes_played} min` : null,
                      row.opponent ? t("against {opponent}", { opponent: row.opponent }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Muted>
                </View>
                <Text style={{ fontSize: 20, color: c.muted }}>›</Text>
              </View>
            </Card>
          ))}

          <Section>{t("Personal records")}</Section>
          <Card>
            {[
              { label: t("Top speed"), best: records.topSpeed, unit: "km/h", digits: 1 },
              { label: t("Longest distance"), best: records.longest, unit: "km", digits: 2 },
              { label: t("Most sprint distance"), best: records.mostSprint, unit: "km", digits: 2 },
              { label: t("Most accelerations"), best: records.mostAccelerations, unit: "", digits: 0 },
            ].map((item) => (
              <View key={item.label} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingVertical: 4 }}>
                <View style={{ flexShrink: 1 }}>
                  <Strong>{item.label}</Strong>
                  <Muted>{item.best ? formatDate(item.best.date) : t("No sessions yet")}</Muted>
                </View>
                <Text style={{ fontSize: 20, fontWeight: "900", color: c.green }}>
                  {item.best ? item.best.value.toFixed(item.digits).replace(".", locale === "en-GB" ? "." : ",") : "–"}
                  {item.best && item.unit ? <Text style={{ fontSize: 12, color: c.muted }}> {item.unit}</Text> : null}
                </Text>
              </View>
            ))}
          </Card>

          <Section>{t("Kilometres per month")}</Section>
          <Card>
            {months.map((month) => {
              const [year, m] = month.key.split("-").map(Number);
              return (
                <View key={month.key} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 3 }}>
                  <Text style={{ width: 52, fontSize: 12, color: c.muted }}>
                    {new Date(year, m - 1, 1).toLocaleDateString(locale, { month: "short" })}
                  </Text>
                  <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: c.line, overflow: "hidden" }}>
                    <View style={{ width: `${(month.km / maxKm) * 100}%`, height: 12, backgroundColor: c.green }} />
                  </View>
                  <Text style={{ width: 64, textAlign: "right", fontSize: 12, fontWeight: "700", color: c.ink }}>{one(month.km)} km</Text>
                </View>
              );
            })}
          </Card>
          <Label>{t("Only data from the GPS vest counts.")}</Label>
        </>
      )}
    </Page>
  );
}
