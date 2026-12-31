/* Copied from the website (lib/risers.ts); keep the two the same. */
import { sessionCounts, type TrustFields } from "./dataTrust";
import { t } from "../i18n";
import { credibleSpeed } from "./sessionMath";

/*
 * Fastest risers: players whose measured numbers went up the most. The
 * last 3 matches are compared with the matches before them, within the
 * last 120 days. Top speed compares the best values; distances compare
 * the average per 90 minutes, so short and long matches weigh the same.
 * Only counted sessions (club uploads and checked GPS files).
 */

type RiserSession = TrustFields & {
  match_date?: string | null;
  minutes_played?: number | null;
  top_speed_kmh?: number | null;
  distance_km?: number | null;
  sprint_distance_km?: number | null;
  high_intensity_distance_km?: number | null;
};

export type RiserMetric = "top_speed_kmh" | "distance_km" | "sprint_distance_km" | "high_intensity_distance_km";

export type Riser = {
  metric: RiserMetric;
  before: number;
  now: number;
  /** now minus before, in the unit of the metric. */
  gain: number;
  /** Gain measured in steps, to compare different numbers fairly. */
  score: number;
  matches: number;
};

const RISER_DAYS = 120;
const RECENT = 3;
const MIN_EARLIER = 2;
const MIN_MINUTES = 45;

/* One step of real progress per number; smaller gains are noise. */
const STEP: Record<RiserMetric, number> = {
  top_speed_kmh: 0.5,
  distance_km: 0.3,
  sprint_distance_km: 0.03,
  high_intensity_distance_km: 0.1,
};

const num = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function compare(metric: RiserMetric, earlier: RiserSession[], recent: RiserSession[]) {
  if (metric === "top_speed_kmh") {
    const a = earlier.map((s) => credibleSpeed(s.top_speed_kmh)).filter((v): v is number => v !== null);
    const b = recent.map((s) => credibleSpeed(s.top_speed_kmh)).filter((v): v is number => v !== null);
    if (a.length < MIN_EARLIER || b.length < 2) return null;
    return { before: Math.max(...a), now: Math.max(...b) };
  }
  const per90 = (s: RiserSession) => {
    const minutes = num(s.minutes_played);
    const value = num(s[metric]);
    return minutes !== null && minutes >= MIN_MINUTES && value !== null ? (value / minutes) * 90 : null;
  };
  const a = earlier.map(per90).filter((v): v is number => v !== null);
  const b = recent.map(per90).filter((v): v is number => v !== null);
  if (a.length < MIN_EARLIER || b.length < 2) return null;
  return { before: average(a), now: average(b) };
}

/* The biggest measured gain of one player, or null when there is none. */
export function biggestGain(rows: RiserSession[], today = new Date()): Riser | null {
  const since = new Date(today.getTime() - RISER_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const matches = rows
    .filter((row) => row.match_date && row.match_date >= since && sessionCounts(row) && (row.session_type ?? "match") === "match")
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  if (matches.length < RECENT + MIN_EARLIER) return null;
  const recent = matches.slice(-RECENT);
  const earlier = matches.slice(0, -RECENT);

  let best: Riser | null = null;
  for (const metric of Object.keys(STEP) as RiserMetric[]) {
    const result = compare(metric, earlier, recent);
    if (!result) continue;
    const gain = result.now - result.before;
    const score = gain / STEP[metric];
    if (score < 1) continue;
    if (!best || score > best.score) best = { metric, ...result, gain, score, matches: matches.length };
  }
  return best;
}

/* "+1.2 km/h" or "+45 m": the gain in the unit people know. */
export function gainText(riser: Pick<Riser, "metric" | "gain">) {
  if (riser.metric === "top_speed_kmh") return `+${riser.gain.toFixed(1)} km/h`;
  if (riser.metric === "distance_km") return `+${riser.gain.toFixed(1)} km`;
  return `+${Math.round(riser.gain * 1000)} m`;
}

/* What the gain is about, short. */
export function gainLabel(metric: RiserMetric) {
  switch (metric) {
    case "top_speed_kmh":
      return t("top speed");
    case "distance_km":
      return t("distance per 90 min");
    case "sprint_distance_km":
      return t("sprint per 90 min");
    default:
      return t("high intensity per 90 min");
  }
}

/* "24.1 → 25.3 km/h" */
export function gainFromTo(riser: Pick<Riser, "metric" | "before" | "now">) {
  if (riser.metric === "top_speed_kmh") return `${riser.before.toFixed(1)} → ${riser.now.toFixed(1)} km/h`;
  if (riser.metric === "distance_km") return `${riser.before.toFixed(1)} → ${riser.now.toFixed(1)} km`;
  return `${Math.round(riser.before * 1000)} → ${Math.round(riser.now * 1000)} m`;
}
