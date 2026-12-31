/* Copied from the website (lib/weeklyGoal.ts); keep the two the same. */
import { addWeeks, periodStart, weekStart } from "./awards";
import type { TrustFields } from "./dataTrust";
import { t } from "../i18n";
import { credibleSpeed } from "./sessionMath";

/*
 * Goal of the week: one GPS number to beat this week (or this turn, when a
 * club rotates a few vests). The goal is a small step above the player's
 * own recent level, so it is always within reach. When a scout predicted a
 * number for the player, the goal works on that number. Calculated from
 * the sessions; nothing is stored.
 *
 * Only measured sessions count: club uploads and GPS files that passed the
 * checks, also the player's own GPS trainings. Numbers typed in by the
 * player never count.
 */

export type GoalSession = TrustFields & {
  match_date?: string | null;
  top_speed_kmh?: number | null;
  distance_km?: number | null;
  sprint_distance_km?: number | null;
  high_intensity_distance_km?: number | null;
  accelerations?: number | null;
};

export type GoalMetric =
  | "sessions"
  | "top_speed_kmh"
  | "distance_km"
  | "sprint_distance_km"
  | "high_intensity_distance_km"
  | "accelerations";

/* The numbers the goal rotates through. */
const ROTATION: GoalMetric[] = ["top_speed_kmh", "distance_km", "sprint_distance_km", "high_intensity_distance_km"];

/** Sessions before the period that set the level. */
const RECENT = 6;
/** Below this many earlier sessions the goal is simply to play. */
const MIN_SESSIONS = 3;

export type WeeklyGoal = {
  metric: GoalMetric;
  /** In the unit of the metric: km/h, km, or a count. */
  target: number;
  /** Best value in this period; null without a session. */
  best: number | null;
  done: boolean;
  /** 0 to 1. */
  progress: number;
  /** The goal follows a scout's prediction. */
  fromScout: boolean;
  /** Goals reached in the last periods before this one, and how many had a session. */
  history: { done: number; played: number };
};

const DAY = 24 * 3600 * 1000;

/* Measured sessions: not under review or rejected, and not typed in by the player. */
export function goalCounts(row: TrustFields) {
  const status = row.review_status ?? "ok";
  const source = row.source ?? "player";
  return (status === "ok" || status === "approved") && (source !== "player" || row.origin === "gps_file");
}

function value(session: GoalSession, metric: GoalMetric) {
  if (metric === "sessions") return 1;
  if (metric === "top_speed_kmh") return credibleSpeed(session.top_speed_kmh);
  const raw = session[metric];
  if (raw === null || raw === undefined || (raw as unknown) === "") return null;
  const number = Number(raw);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const roundUp = (number: number, step: number) => Math.ceil(number / step - 1e-9) * step;

/* The target for one metric from the earlier sessions. */
function targetFor(metric: GoalMetric, earlier: GoalSession[]) {
  if (metric === "sessions") return 1;
  const recent = earlier
    .slice(-RECENT)
    .map((session) => value(session, metric))
    .filter((number): number is number => number !== null);
  const all = earlier.map((session) => value(session, metric)).filter((number): number is number => number !== null);
  if (recent.length < MIN_SESSIONS) return null;
  const level = median(recent);
  const best = Math.max(...all);
  if (metric === "top_speed_kmh") return Math.min(roundUp(best, 0.1), roundUp(level + 0.5, 0.1));
  // Distances in km: steps of 100 m for distance, 10 m for sprints and high intensity.
  const step = metric === "distance_km" ? 0.1 : metric === "accelerations" ? 1 : 0.01;
  return Math.min(roundUp(best, step), roundUp(level * 1.05, step));
}

function periodIndex(start: string, periodWeeks: number) {
  return Math.floor((Date.parse(`${start}T00:00:00Z`) - Date.UTC(2024, 0, 1)) / (7 * DAY * periodWeeks));
}

/* The goal for the period that starts on a Monday. */
function goalForPeriod(sessions: GoalSession[], start: string, periodWeeks: number, scoutMetric: GoalMetric | null) {
  const end = addWeeks(start, periodWeeks);
  const earlier = sessions.filter((session) => String(session.match_date) < start);
  const inPeriod = sessions.filter((session) => String(session.match_date) >= start && String(session.match_date) < end);

  let metric: GoalMetric = "sessions";
  let target = 1;
  let fromScout = false;
  if (earlier.length >= MIN_SESSIONS) {
    const scoutTarget = scoutMetric ? targetFor(scoutMetric, earlier) : null;
    if (scoutMetric && scoutTarget !== null) {
      metric = scoutMetric;
      target = scoutTarget;
      fromScout = true;
    } else {
      // Rotate through the numbers that have enough data, so every week asks something else.
      const options = ROTATION.map((candidate) => ({ candidate, goal: targetFor(candidate, earlier) })).filter(
        (option): option is { candidate: GoalMetric; goal: number } => option.goal !== null
      );
      if (options.length) {
        const pick = options[periodIndex(start, periodWeeks) % options.length];
        metric = pick.candidate;
        target = pick.goal;
      }
    }
  }

  const values = inPeriod.map((session) => value(session, metric)).filter((number): number is number => number !== null);
  const best = metric === "sessions" ? (inPeriod.length ? inPeriod.length : null) : values.length ? Math.max(...values) : null;
  const done = best !== null && best >= target - 1e-9;
  return { metric, target, best, done, fromScout, played: inPeriod.length > 0 };
}

export function weeklyGoal(
  rows: GoalSession[],
  today = new Date(),
  periodWeeks = 1,
  scoutMetric: GoalMetric | null = null
): WeeklyGoal {
  const span = Math.max(1, Math.round(periodWeeks));
  const sessions = rows
    .filter((row) => row.match_date && goalCounts(row))
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  const start = periodStart(weekStart(today), span);
  const current = goalForPeriod(sessions, start, span, scoutMetric);

  const history = { done: 0, played: 0 };
  for (let back = 1; back <= 4; back++) {
    const past = goalForPeriod(sessions, addWeeks(start, -back * span), span, scoutMetric);
    if (past.played) history.played++;
    if (past.done) history.done++;
  }

  return {
    metric: current.metric,
    target: current.target,
    best: current.best,
    done: current.done,
    progress: current.best === null ? 0 : Math.min(1, current.best / current.target),
    fromScout: current.fromScout,
    history,
  };
}

/* A number in the unit the goal is shown in. */
export function goalValue(metric: GoalMetric, number: number) {
  if (metric === "top_speed_kmh") return `${number.toFixed(1)} km/h`;
  if (metric === "distance_km") return `${number.toFixed(1)} km`;
  if (metric === "sprint_distance_km" || metric === "high_intensity_distance_km") return `${Math.round(number * 1000)} m`;
  return String(Math.round(number));
}

/* What to do, in one short sentence. */
export function goalText(goal: Pick<WeeklyGoal, "metric" | "target">) {
  const target = goalValue(goal.metric, goal.target);
  switch (goal.metric) {
    case "top_speed_kmh":
      return t("Reach {value} in one session", { value: target });
    case "distance_km":
      return t("Run {value} in one session", { value: target });
    case "sprint_distance_km":
      return t("Sprint {value} in one session", { value: target });
    case "high_intensity_distance_km":
      return t("Run {value} at high intensity in one session", { value: target });
    case "accelerations":
      return t("Make {value} accelerations in one session", { value: target });
    default:
      return t("Play one session with the GPS vest");
  }
}
