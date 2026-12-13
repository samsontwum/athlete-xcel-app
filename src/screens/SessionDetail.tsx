import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Back, Busy, Button, Card, ErrorText, Label, Muted, Page, Stat, Title } from "../ui";
import { loadAnalysis, loadReplay, type AnalysisRow, type Views } from "../sessionAnalysis";
import { Heatmap, Intensity, SpeedZones, SprintMap } from "../charts";
import Replay from "../replay";
import type { AttackDirection } from "../shared/pitchHalves";
import { CompareCard, HalvesCard } from "../sessionParts";
import MatchCard from "../matchCard";
import { MetricSheet } from "../improveParts";
import { levelOf } from "../improve";
import { ownAverage, type MetricKey } from "../metricInfo";
import { showMetric } from "./Stats";
import type { SessionRow } from "../sessions";
import type { TrackView } from "../shared/trackViews";
import { SITE_URL } from "../supabase";
import { formatDate, locale, t } from "../i18n";

/*
 * The full analysis of one session in the app, like the session page of
 * the website: the key numbers, the heat map, sprints, intensity, speed
 * zones and the replay.
 */
export default function SessionDetail({
  id,
  userId,
  onBack,
  ownRows,
  dateOfBirth,
}: {
  id: number;
  userId: string;
  onBack: () => void;
  /** The signed-in player's own sessions, for "your average" in the explanations. */
  ownRows?: SessionRow[] | null;
  dateOfBirth?: string | null;
}) {
  const { c } = useTheme();
  const [data, setData] = useState<{ row: AnalysisRow; views: Views } | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [track, setTrack] = useState<TrackView | null>(null);
  // The direction of play once it is changed here (else the saved one).
  const [direction, setDirection] = useState<AttackDirection | null | undefined>(undefined);
  // "What does this mean?" for the number that was tapped.
  const [info, setInfo] = useState<{ metric: MetricKey; value: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    loadAnalysis(id)
      .then((loaded) => mounted && setData(loaded))
      .catch(() => {
        if (!mounted) return;
        setData(null);
        setError(t("Something went wrong. Try again in a moment."));
      });
    loadReplay(id).then((loaded) => mounted && setTrack(loaded));
    return () => {
      mounted = false;
    };
  }, [id]);

  if (data === undefined)
    return (
      <Page>
        <Back onPress={onBack} />
        <Busy text={t("Loading…")} />
      </Page>
    );
  if (!data)
    return (
      <Page>
        <Back onPress={onBack} />
        {error ? <ErrorText>{error}</ErrorText> : <Muted>{t("This session was not found.")}</Muted>}
      </Page>
    );

  const { row, views } = data;
  const decimal = (value: number | null, digits: number) =>
    value === null || value === undefined ? "–" : Number(value).toFixed(digits).replace(".", locale === "en-GB" ? "." : ",");
  const minutes = Number(row.minutes_played) || 0;
  const distanceM = row.distance_km === null ? null : Number(row.distance_km) * 1000;
  const sprintList = views.sprints?.sprints ?? null;
  const details = [
    { label: t("Metres per minute"), value: distanceM !== null && minutes >= 10 ? `${Math.round(distanceM / minutes)}` : null },
    { label: t("Sprints"), value: sprintList ? String(sprintList.length) : null },
    { label: t("Longest sprint"), value: sprintList && sprintList.length ? `${Math.round(Math.max(...sprintList.map((sprint) => sprint.metres)))} m` : null },
    {
      label: t("High intensity share"),
      value: distanceM && row.high_intensity_distance_km !== null ? `${Math.round(((Number(row.high_intensity_distance_km) * 1000) / distanceM) * 100)}%` : null,
    },
  ].filter((item) => item.value !== null);
  const hasCharts = Boolean(views.heatmap || views.intensity || views.sprints || views.zones);
  const pitch = views.heatmap;
  const attack = direction === undefined ? views.direction : direction;
  const training = row.session_type === "training";

  return (
    <Page>
      <Back onPress={onBack} />
      <Label>{training ? t("TRAINING ANALYSIS") : t("MATCH ANALYSIS")}</Label>
      <Title>{row.match_date ? formatDate(row.match_date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : t("No date")}</Title>
      {!!row.minutes_played && <Muted>{t("{minutes} minutes", { minutes: row.minutes_played })}</Muted>}
      {training && !!row.opponent && <Muted>{t("against {opponent}", { opponent: row.opponent })}</Muted>}
      {!training && <MatchCard row={row} own={row.player_id === userId} onSaved={(saved) => setData((current) => (current ? { ...current, row: saved } : current))} />}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Stat label={t("Distance")} value={decimal(row.distance_km, 2)} unit="km" onInfo={() => setInfo({ metric: "distance", value: `${decimal(row.distance_km, 2)} km` })} />
        <Stat label={t("Top speed")} value={decimal(row.top_speed_kmh, 1)} unit="km/h" onInfo={() => setInfo({ metric: "top_speed", value: `${decimal(row.top_speed_kmh, 1)} km/h` })} />
        <Stat
          label={t("High intensity")}
          value={decimal(row.high_intensity_distance_km, 2)}
          unit="km"
          onInfo={() => setInfo({ metric: "high_intensity", value: `${decimal(row.high_intensity_distance_km, 2)} km` })}
        />
        <Stat
          label={t("Sprint distance")}
          value={decimal(row.sprint_distance_km, 2)}
          unit="km"
          onInfo={() => setInfo({ metric: "sprint_distance", value: `${decimal(row.sprint_distance_km, 2)} km` })}
        />
        <Stat label={t("Accelerations")} value={decimal(row.accelerations, 0)} onInfo={() => setInfo({ metric: "accelerations", value: decimal(row.accelerations, 0) })} />
        <Stat label={t("Decelerations")} value={decimal(row.decelerations, 0)} onInfo={() => setInfo({ metric: "decelerations", value: decimal(row.decelerations, 0) })} />
      </View>

      {details.length > 0 && (
        <Card style={{ flexDirection: "row", flexWrap: "wrap", padding: 0, gap: 0 }}>
          {details.map((item, index) => (
            <View key={item.label} style={{ width: "50%", paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: index > 1 ? 1 : 0, borderTopColor: c.line }}>
              <Text style={{ fontSize: 12, color: c.muted }}>{item.label}</Text>
              <Text style={{ fontSize: 18, fontWeight: "900", color: c.ink }}>{item.value}</Text>
            </View>
          ))}
        </Card>
      )}

      {!hasCharts && (
        <Card>
          <Muted>
            {row.origin === "gps_file"
              ? t("This session was uploaded before the charts existed. Upload the raw file again to see the heat map and the other charts.")
              : t("Charts are made from the raw GPS file of the vest. This session was added as a table, so there are no charts.")}
          </Muted>
        </Card>
      )}

      {views.halves ? (
        <Card>
          <HalvesCard row={row} halves={views.halves} direction={attack} canEdit={row.player_id === userId} onChange={setDirection} />
        </Card>
      ) : (
        views.heatmap && (
          <Card>
            <Heatmap view={views.heatmap} />
          </Card>
        )
      )}
      {track && (
        <Card>
          <Replay track={track} direction={views.halves ? attack : null} />
        </Card>
      )}
      {views.sprints && (
        <Card>
          <SprintMap view={views.sprints} lengthM={pitch?.lengthM ?? 105} widthM={pitch?.widthM ?? 68} />
        </Card>
      )}
      {views.intensity && (
        <Card>
          <Intensity view={views.intensity} />
        </Card>
      )}
      {views.zones && (
        <Card>
          <SpeedZones view={views.zones} />
        </Card>
      )}
      {hasCharts && <CompareCard row={row} />}

      <MetricSheet
        metric={info?.metric ?? null}
        value={info?.value}
        average={info && ownRows && row.player_id === userId ? showMetric(info.metric, ownAverage(ownRows, info.metric, training)) : null}
        level={levelOf(row.player_id === userId ? dateOfBirth : null)}
        onClose={() => setInfo(null)}
      />
      <Button label={t("Open on the platform")} onPress={() => Linking.openURL(`${SITE_URL}/player/session?id=${row.id}`)} secondary />
    </Page>
  );
}
