/* Copied from the website (lib/playerCompare.ts); keep the two the same. */
import { sessionCounts, type TrustFields } from "./dataTrust";
import { credibleSpeed, matchesOrTrainings } from "./sessionMath";

/*
 * Comparing two players on their GPS numbers (radar chart).
 *
 * Only sessions that count, from the last 120 days. Volume numbers are
 * per 90 minutes (all metres over all minutes, from matches of at least 45
 * minutes; a long match weighs more than a short one, as in the score), so a
 * player who played one half is compared fairly; top speed is the best.
 * 100 on the chart is a fixed reference for a strong senior player, the
 * same for everyone, so the chart never changes when other players do.
 */

export const COMPARE_DAYS = 120;
const MIN_MINUTES = 45;

export type CompareKey =
  | "top_speed_kmh"
  | "distance_km"
  | "high_intensity_distance_km"
  | "sprint_distance_km"
  | "accelerations"
  | "decelerations";

export const COMPARE_METRICS: {
  key: CompareKey;
  label: string;
  unit: string;
  digits: number;
  /** The value shown as 100 on the chart. */
  reference: number;
  per90: boolean;
}[] = [
  { key: "top_speed_kmh", label: "Top speed", unit: "km/h", digits: 1, reference: 34, per90: false },
  { key: "distance_km", label: "Distance", unit: "km", digits: 1, reference: 11, per90: true },
  { key: "high_intensity_distance_km", label: "High intensity", unit: "km", digits: 2, reference: 3, per90: true },
  { key: "sprint_distance_km", label: "Sprint distance", unit: "km", digits: 2, reference: 1, per90: true },
  { key: "accelerations", label: "Accelerations", unit: "", digits: 0, reference: 30, per90: true },
  { key: "decelerations", label: "Decelerations", unit: "", digits: 0, reference: 30, per90: true },
];

export type CompareRow = TrustFields & {
  player_id: string;
  minutes_played?: number | string | null;
  top_speed_kmh?: number | string | null;
  distance_km?: number | string | null;
  high_intensity_distance_km?: number | string | null;
  sprint_distance_km?: number | string | null;
  accelerations?: number | string | null;
  decelerations?: number | string | null;
};

export type CompareProfile = {
  sessions: number;
  values: Record<CompareKey, number | null>;
};

const num = (value: unknown) => {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * One player's comparison numbers from his session rows. Top speed is his
 * best, or with `topSpeed: "average"` the average of his sessions (to set
 * one session against his usual level).
 */
export function compareProfile(rows: CompareRow[], options: { topSpeed?: "best" | "average" } = {}): CompareProfile {
  // Matches with matches: trainings only when a player has no match yet.
  const counted = matchesOrTrainings(rows.filter((row) => sessionCounts(row))).rows;
  const values = {} as Record<CompareKey, number | null>;
  for (const metric of COMPARE_METRICS) {
    if (!metric.per90) {
      const best = counted.map((row) => credibleSpeed(row[metric.key])).filter((value): value is number => value !== null);
      values[metric.key] = !best.length
        ? null
        : options.topSpeed === "average"
          ? best.reduce((sum, value) => sum + value, 0) / best.length
          : Math.max(...best);
      continue;
    }
    let total = 0;
    let time = 0;
    for (const row of counted) {
      const minutes = num(row.minutes_played);
      const value = num(row[metric.key]);
      if (minutes === null || minutes < MIN_MINUTES || value === null) continue;
      total += value;
      time += minutes;
    }
    values[metric.key] = time > 0 ? (total / time) * 90 : null;
  }
  return { sessions: counted.length, values };
}

/** 0 to 100 on the chart (values above the reference stay at 100). */
export function compareScore(key: CompareKey, value: number | null) {
  if (value === null) return 0;
  const metric = COMPARE_METRICS.find((item) => item.key === key)!;
  return Math.max(0, Math.min(100, (value / metric.reference) * 100));
}

export function compareSince(today = new Date()) {
  const date = new Date(today.getTime() - COMPARE_DAYS * 24 * 3600 * 1000);
  return date.toISOString().slice(0, 10);
}

/** Shortest session that is set against the average (per 90 minutes). */
export const SESSION_MIN_MINUTES = 20;

/** The numbers of one session, per 90 minutes, to set against the player's average. */
export function sessionProfile(row: CompareRow): CompareProfile {
  const minutes = num(row.minutes_played);
  const values = {} as Record<CompareKey, number | null>;
  for (const metric of COMPARE_METRICS) {
    const value = num(row[metric.key]);
    values[metric.key] = !metric.per90
      ? credibleSpeed(value)
      : value !== null && minutes !== null && minutes >= SESSION_MIN_MINUTES
        ? (value / minutes) * 90
        : null;
  }
  return { sessions: 1, values };
}
