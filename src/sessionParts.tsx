import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "./theme";
import { Card, Choice, ErrorText, Muted } from "./ui";
import { COMPARE_COLORS, CompareRadar, Heatmap } from "./charts";
import { alignedHeatmap, halfHeatmap, suggestDirection, wholeHeatmap, zoneShares, type AttackDirection, type HalvesView } from "./shared/pitchHalves";
import { COMPARE_METRICS, SESSION_MIN_MINUTES, sessionProfile, type CompareProfile } from "./shared/playerCompare";
import { isTrainingSession } from "./shared/sessionMath";
import { loadAverage, loadPosition, saveDirection, type AnalysisRow } from "./sessionAnalysis";
import { locale, t } from "./i18n";

/*
 * Two parts of the session analysis, as on the website:
 * - the heat map per half and the direction of play (HalvesHeatmap);
 * - this session against the player's own average (SessionCompare).
 */

const Title = ({ children }: { children: string }) => {
  const { c } = useTheme();
  return <Text style={{ fontSize: 15, fontWeight: "900", color: c.ink }}>{children}</Text>;
};

const Small = ({ children }: { children: React.ReactNode }) => {
  const { c } = useTheme();
  return <Text style={{ fontSize: 11, color: c.muted, lineHeight: 15 }}>{children}</Text>;
};

/* ---------- Heat map per half, and the direction of play ---------- */

export function HalvesCard({
  row,
  halves,
  direction,
  canEdit,
  onChange,
}: {
  row: AnalysisRow;
  halves: HalvesView;
  direction: AttackDirection | null;
  canEdit: boolean;
  onChange: (direction: AttackDirection) => void;
}) {
  const { c } = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [position, setPosition] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadPosition(row.player_id).then(setPosition);
  }, [row.player_id]);

  const suggestion = useMemo(() => suggestDirection(halves, position), [halves, position]);
  const shares = useMemo(() => (direction ? zoneShares(halves, direction) : null), [halves, direction]);
  const minutes = (index: 0 | 1) => Math.round(halves.halves[index].seconds / 60);
  // Once the direction is known: the map in the direction of play, each half as played, or the whole match as played.
  const [show, setShow] = useState<"play" | "halves" | "whole">("play");

  async function save(value: AttackDirection) {
    setBusy(true);
    setError("");
    try {
      await saveDirection(row.id, value);
      setChoosing(false);
      onChange(value);
    } catch {
      setError(t("The direction could not be saved. Only the player or his club can set it."));
    } finally {
      setBusy(false);
    }
  }

  if (!direction || choosing) {
    return (
      <View style={{ gap: 10 }}>
        <Title>{t("Heat map per half")}</Title>
        <Small>
          {t("Teams change ends at half-time. Say which way the team attacked in the first half: then both halves are turned the same way and own half, attacking third and box become real numbers.")}
        </Small>
        <Heatmap view={halfHeatmap(halves, 0)} title={t("1st half · {min} min", { min: minutes(0) })} />
        <Heatmap view={halfHeatmap(halves, 1)} title={t("2nd half · {min} min", { min: minutes(1) })} />
        {canEdit ? (
          <View style={{ backgroundColor: c.canvas, borderRadius: 12, padding: 12, gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: c.ink }}>{t("Which way did the team attack in the 1st half, on this drawing?")}</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["left", "right"] as const).map((value) => {
                const on = direction === value;
                return (
                  <Pressable
                    key={value}
                    disabled={busy}
                    onPress={() => save(value)}
                    style={{ flex: 1, borderWidth: 1, borderColor: on ? c.green : c.line, backgroundColor: on ? c.green : c.card, borderRadius: 12, paddingVertical: 12, alignItems: "center", gap: 4, opacity: busy ? 0.5 : 1 }}
                  >
                    <Text style={{ fontWeight: "900", color: on ? c.onGreen : c.ink }}>{value === "left" ? `← ${t("To the left")}` : `${t("To the right")} →`}</Text>
                    {suggestion === value && !on && (
                      <Text style={{ fontSize: 10, fontWeight: "900", color: c.green }}>{t("Suggestion")}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
            {choosing && (
              <Pressable onPress={() => setChoosing(false)}>
                <Text style={{ color: c.muted, fontWeight: "700", textAlign: "center" }}>{t("Cancel")}</Text>
              </Pressable>
            )}
            <Small>
              {suggestion
                ? t("The suggestion comes from the position and where the player was in each half. It is only used once you confirm it.")
                : t("Tip: think of a goal or a chance in the 1st half, or where the keeper stood. Nothing is guessed: the numbers only change once you choose.")}
            </Small>
          </View>
        ) : (
          <Small>{t("The player or his club can set the direction of play.")}</Small>
        )}
        {!!error && <ErrorText>{error}</ErrorText>}
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <Choice
        options={[
          { value: "play", label: t("In the direction of play") },
          { value: "halves", label: t("Per half") },
          { value: "whole", label: t("Whole match") },
        ]}
        value={show}
        onChange={setShow}
      />
      {show === "halves" && (
        <>
          <Heatmap view={halfHeatmap(halves, 0)} title={t("1st half · {min} min", { min: minutes(0) })} />
          <Heatmap view={halfHeatmap(halves, 1)} title={t("2nd half · {min} min", { min: minutes(1) })} />
          <Small>{t("Each half as it was played. Teams change ends at half-time, so the player is on the other side of the drawing after the break.")}</Small>
        </>
      )}
      {show === "whole" && (
        <>
          <Heatmap view={wholeHeatmap(halves)} title={t("Whole match as played")} />
          <Small>{t("Both halves together as they were played, without turning the second half.")}</Small>
        </>
      )}
      {show === "play" && <Heatmap view={alignedHeatmap(halves, direction)} title={t("Heat map in the direction of play")} play />}
      {show === "play" && shares && (
        <>
          <Title>{t("Where on the pitch")}</Title>
          <Small>
            {t("Both halves turned so the team attacks to the right · 1st half {first} min, 2nd half {second} min.", { first: shares.minutes[0], second: shares.minutes[1] })}
          </Small>
          <Bars
            rows={[
              { label: t("Own third"), pct: shares.ownThird },
              { label: t("Middle third"), pct: shares.middleThird },
              { label: t("Attacking third"), pct: shares.attackingThird },
            ]}
          />
          <Bars
            rows={[
              { label: t("Own box"), pct: shares.ownBox },
              { label: t("Opponent's box"), pct: shares.opponentBox },
            ]}
          />
          {halves.proper ? (
            <Bars
              rows={[
                { label: t("Left flank"), pct: shares.left },
                { label: t("Centre"), pct: shares.centre },
                { label: t("Right flank"), pct: shares.right },
              ]}
            />
          ) : (
            <Small>{t("The pitch was marked mirrored in the vest app, so left and right flank are not shown.")}</Small>
          )}
          <Small>{t("Share of the playing time, without the break. Direction of play confirmed by the player or his club.")}</Small>
        </>
      )}
      {canEdit && (
        <Pressable onPress={() => setChoosing(true)}>
          <Text style={{ color: c.green, fontWeight: "800" }}>{t("Change direction")}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Bars({ rows }: { rows: { label: string; pct: number }[] }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {rows.map((row) => (
        <View key={row.label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text numberOfLines={1} style={{ width: 118, fontSize: 12, fontWeight: "700", color: c.ink }}>
            {row.label}
          </Text>
          <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.canvas, overflow: "hidden" }}>
            <View style={{ width: `${Math.min(100, Math.max(0, row.pct))}%`, height: "100%", borderRadius: 4, backgroundColor: c.green }} />
          </View>
          <Text style={{ width: 38, textAlign: "right", fontSize: 12, fontWeight: "900", color: c.ink }}>{row.pct}%</Text>
        </View>
      ))}
    </View>
  );
}

/* ---------- This session against the average ---------- */

export function CompareCard({ row }: { row: AnalysisRow }) {
  const { c } = useTheme();
  const [average, setAverage] = useState<CompareProfile | null>(null);
  const training = isTrainingSession(row);

  useEffect(() => {
    let mounted = true;
    loadAverage(row).then((profile) => mounted && setAverage(profile));
    return () => {
      mounted = false;
    };
  }, [row]);

  if (!(Number(row.minutes_played) >= SESSION_MIN_MINUTES) || !average || average.sessions === 0) return null;
  const profiles: [CompareProfile, CompareProfile] = [sessionProfile(row), average];
  const names = [training ? t("This training") : t("This match"), t("Your average")];
  const decimal = locale === "en-GB" ? "." : ",";

  return (
    <Card style={{ gap: 8 }}>
      <Title>{t("Compared with the average")}</Title>
      <Small>
        {training
          ? t("This training per 90 minutes, next to the average of the other trainings in the last 120 days.")
          : t("This match per 90 minutes, next to the average of the other matches in the last 120 days.")}
      </Small>
      <CompareRadar profiles={profiles} />
      <View style={{ flexDirection: "row", paddingVertical: 4 }}>
        <Text style={{ flex: 1, fontSize: 12, color: c.muted, fontWeight: "700" }}>{t("GPS number")}</Text>
        {names.map((name, index) => (
          <View key={name} style={{ width: 92, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COMPARE_COLORS[index] }} />
            <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted, fontWeight: "700" }}>
              {name}
            </Text>
          </View>
        ))}
      </View>
      {COMPARE_METRICS.map((metric) => {
        const a = profiles[0].values[metric.key];
        const b = profiles[1].values[metric.key];
        const format = (value: number | null) => (value === null ? "–" : `${value.toFixed(metric.digits).replace(".", decimal)}${metric.unit ? ` ${metric.unit}` : ""}`);
        return (
          <View key={metric.key} style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 6 }}>
            <Text style={{ flex: 1, fontSize: 13, color: c.ink }}>
              {t(metric.label)}
              {metric.per90 ? <Text style={{ fontSize: 11, color: c.muted }}> · {t("per 90 min")}</Text> : null}
            </Text>
            <Text style={{ width: 92, textAlign: "right", fontSize: 13, color: c.ink, fontWeight: a !== null && (b === null || a > b) ? "900" : "400" }}>{format(a)}</Text>
            <Text style={{ width: 92, textAlign: "right", fontSize: 13, color: c.ink, fontWeight: b !== null && (a === null || b > a) ? "900" : "400" }}>{format(b)}</Text>
          </View>
        );
      })}
      <Muted>{t("Average of {count} trusted sessions. 100 on the chart is a strong senior level, the same for every player.", { count: average.sessions })}</Muted>
    </Card>
  );
}
