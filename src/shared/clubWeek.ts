/* Copied from the website (lib/clubWeek.ts); keep the two the same. */
import { playerScore, type ClubContext, type ClubMatch } from "./clubData";
import { sessionCounts } from "./dataTrust";
import { t } from "../i18n";
import { credibleSpeed, isTrainingSession } from "./sessionMath";

/*
 * The club's week: a short recap and a squad challenge that changes every
 * week. Calculated from the matches already loaded; nothing is stored.
 */

const DAY = 24 * 3600 * 1000;

/* Monday 00:00 (UTC) of the week of a date. */
export function weekStart(date: Date) {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

function inRange(match: ClubMatch, from: Date, to: Date) {
  if (!match.match_date) return false;
  const time = new Date(match.match_date).getTime();
  return time >= from.getTime() && time < to.getTime();
}

export type WeekRecap = {
  sessions: number;
  activePlayers: number;
  squad: number;
  lastWeekSessions: number;
  riser: { id: string; name: string; change: number } | null;
};

export function weekRecap(context: ClubContext, now = new Date()): WeekRecap {
  const thisWeek = weekStart(now);
  const nextWeek = new Date(thisWeek.getTime() + 7 * DAY);
  const lastWeek = new Date(thisWeek.getTime() - 7 * DAY);

  const current = context.matches.filter((match) => inRange(match, thisWeek, nextWeek));
  const previous = context.matches.filter((match) => inRange(match, lastWeek, thisWeek));

  // Biggest step forward: score of the latest session against the three
  // before it of the same kind (a match is never compared with trainings).
  let riser: WeekRecap["riser"] = null;
  for (const player of context.players) {
    const all = context.matches
      .filter((match) => match.player_id === player.id && match.match_date)
      .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
    const latest = all[all.length - 1];
    if (!latest || !inRange(latest, lastWeek, nextWeek)) continue;
    const before3 = all.slice(0, -1).filter((match) => isTrainingSession(match) === isTrainingSession(latest)).slice(-3);
    if (before3.length < 3) continue;
    const now = playerScore(player, [latest])?.overall;
    const before = playerScore(player, before3)?.overall;
    if (now === undefined || before === undefined) continue;
    const change = Math.round(now - before);
    if (change > 0 && (!riser || change > riser.change)) {
      riser = { id: player.id, name: player.full_name ?? t("Player"), change };
    }
  }

  return {
    sessions: current.length,
    activePlayers: new Set(current.map((match) => match.player_id)).size,
    squad: context.players.length,
    lastWeekSessions: previous.length,
    riser,
  };
}

type Metric = {
  key: "top_speed_kmh" | "distance_km" | "sprint_distance_km" | "accelerations";
  title: string;
  unit: string;
  format: (value: number) => string;
};

const CHALLENGES: Metric[] = [
  { key: "top_speed_kmh", title: "Fastest player", unit: "km/h", format: (v) => v.toFixed(1) },
  { key: "distance_km", title: "Most distance in one session", unit: "km", format: (v) => v.toFixed(2) },
  { key: "sprint_distance_km", title: "Most sprint metres in one session", unit: "m", format: (v) => String(Math.round(v * 1000)) },
  { key: "accelerations", title: "Most accelerations in one session", unit: "", format: (v) => String(Math.round(v)) },
];

export type Challenge = {
  title: string;
  unit: string;
  endsOn: Date;
  leaders: { id: string; name: string; photo: string | null; value: string }[];
  lastWinner: { name: string; value: string } | null;
};

function leaderboard(context: ClubContext, all: ClubMatch[], metric: Metric) {
  // Only sessions that count: club uploads that are not waiting for review.
  const matches = all.filter(sessionCounts);
  const best = new Map<string, number>();
  for (const match of matches) {
    const raw = metric.key === "top_speed_kmh" ? credibleSpeed(match.top_speed_kmh) : match[metric.key];
    if (raw === null || raw === undefined) continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) continue;
    best.set(match.player_id, Math.max(best.get(match.player_id) ?? 0, value));
  }
  return [...best.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const player = context.players.find((p) => p.id === id);
      return { id, name: player?.full_name ?? t("Player"), photo: player?.profile_photo_url ?? null, value: metric.format(value) };
    });
}

/* A new challenge every week, the same for the whole squad. */
export function weekChallenge(context: ClubContext, now = new Date()): Challenge {
  const thisWeek = weekStart(now);
  const nextWeek = new Date(thisWeek.getTime() + 7 * DAY);
  const lastWeek = new Date(thisWeek.getTime() - 7 * DAY);
  const weekNumber = Math.floor(thisWeek.getTime() / (7 * DAY));
  const metric = CHALLENGES[weekNumber % CHALLENGES.length];
  const lastMetric = CHALLENGES[(weekNumber - 1 + CHALLENGES.length) % CHALLENGES.length];

  const leaders = leaderboard(
    context,
    context.matches.filter((match) => inRange(match, thisWeek, nextWeek)),
    metric
  ).slice(0, 5);
  const previous = leaderboard(
    context,
    context.matches.filter((match) => inRange(match, lastWeek, thisWeek)),
    lastMetric
  )[0];

  return {
    title: t(metric.title),
    unit: metric.unit,
    endsOn: new Date(nextWeek.getTime() - DAY),
    leaders,
    lastWinner: previous
      ? { name: previous.name, value: `${previous.value}${lastMetric.unit ? ` ${lastMetric.unit}` : ""} · ${t(lastMetric.title).toLowerCase()}` }
      : null,
  };
}
