/* Copied from the website (lib/training.ts); keep the two the same. */
import type { ClubMatch, ClubPlayer } from "./clubData";
import { t } from "../i18n";
import { ageOn, credibleSpeed } from "./sessionMath";

/*
 * Numbers for the Training page: training days, weekly attendance, each
 * player's effort over the last four weeks, and a load watch that flags
 * players whose running went up much faster than usual.
 */

const DAY = 24 * 3600 * 1000;

const num = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const round1 = (value: number) => Math.round(value * 10) / 10;
const time = (date: string) => Date.parse(`${date.slice(0, 10)}T12:00:00Z`);

export const isTraining = (match: ClubMatch) => match.session_type === "training";

function mondayOf(value: number) {
  const date = new Date(value);
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day);
  return date.toISOString().slice(0, 10);
}

function average(values: (number | null)[]) {
  const list = values.filter((value): value is number => value !== null);
  return list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
}

export type TrainingDay = {
  date: string;
  players: number;
  avgDistanceKm: number | null;
  topSpeedKmh: number | null;
  sprintMetres: number | null;
};

/** Training days, newest first. */
export function trainingDays(matches: ClubMatch[]): TrainingDay[] {
  const byDate = new Map<string, ClubMatch[]>();
  for (const match of matches) {
    if (!isTraining(match) || !match.match_date) continue;
    const date = match.match_date.slice(0, 10);
    byDate.set(date, [...(byDate.get(date) ?? []), match]);
  }
  return [...byDate.entries()]
    .map(([date, rows]) => {
      const avg = average(rows.map((row) => num(row.distance_km)));
      const top = Math.max(0, ...rows.map((row) => credibleSpeed(row.top_speed_kmh) ?? 0));
      const sprint = rows.reduce((sum, row) => sum + (num(row.sprint_distance_km) ?? 0), 0);
      return {
        date,
        players: new Set(rows.map((row) => row.player_id)).size,
        avgDistanceKm: avg === null ? null : round1(avg),
        topSpeedKmh: top > 0 ? round1(top) : null,
        sprintMetres: sprint > 0 ? Math.round(sprint * 1000) : null,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export type TrainingWeek = { week: string; sessions: number; attendance: number };

/** The last `count` weeks, oldest first: training days and player-sessions. */
export function trainingWeeks(matches: ClubMatch[], now = Date.now(), count = 8): TrainingWeek[] {
  const thisWeek = time(mondayOf(now));
  const weeks: TrainingWeek[] = Array.from({ length: count }, (_, index) => ({
    week: new Date(thisWeek - (count - 1 - index) * 7 * DAY).toISOString().slice(0, 10),
    sessions: 0,
    attendance: 0,
  }));
  const days = new Map<string, Set<string>>();
  for (const match of matches) {
    if (!isTraining(match) || !match.match_date) continue;
    const week = mondayOf(time(match.match_date));
    const slot = weeks.find((item) => item.week === week);
    if (!slot) continue;
    slot.attendance++;
    const key = week;
    days.set(key, (days.get(key) ?? new Set()).add(match.match_date.slice(0, 10)));
  }
  for (const slot of weeks) slot.sessions = days.get(slot.week)?.size ?? 0;
  return weeks;
}

export type PlayerEffort = {
  id: string;
  name: string;
  sessions: number;
  avgDistanceKm: number | null;
  /** Change in average distance against the four weeks before, in %. */
  trendPct: number | null;
  topSpeedKmh: number | null;
  lastTrained: string | null;
};

/** Each player's training over the last 28 days, most sessions first. */
export function playerEffort(players: ClubPlayer[], matches: ClubMatch[], now = Date.now()): PlayerEffort[] {
  const recentFrom = now - 28 * DAY;
  const earlierFrom = now - 56 * DAY;
  return players
    .map((player) => {
      const own = matches.filter((match) => match.player_id === player.id && isTraining(match) && match.match_date);
      const recent = own.filter((match) => time(match.match_date!) > recentFrom && time(match.match_date!) <= now);
      const earlier = own.filter((match) => time(match.match_date!) > earlierFrom && time(match.match_date!) <= recentFrom);
      const avgNow = average(recent.map((match) => num(match.distance_km)));
      const avgBefore = average(earlier.map((match) => num(match.distance_km)));
      const top = Math.max(0, ...recent.map((match) => credibleSpeed(match.top_speed_kmh) ?? 0));
      const last = own.map((match) => match.match_date!.slice(0, 10)).sort().pop() ?? null;
      return {
        id: player.id,
        name: player.full_name || t("Unnamed player"),
        sessions: recent.length,
        avgDistanceKm: avgNow === null ? null : round1(avgNow),
        trendPct: avgNow !== null && avgBefore ? Math.round(((avgNow - avgBefore) / avgBefore) * 100) : null,
        topSpeedKmh: top > 0 ? round1(top) : null,
        lastTrained: last,
      };
    })
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
}

export type LoadStatus = "risk" | "watch" | "good" | "low";

export type PlayerLoad = {
  id: string;
  name: string;
  /** Under 13: lighter advice. */
  young: boolean;
  thisWeekKm: number;
  usualWeekKm: number;
  /** This week against a usual week; 1 = the same. */
  ratio: number;
  status: LoadStatus;
};

export type SquadLoad = {
  players: PlayerLoad[];
  /** Players without enough earlier weeks to compare. */
  unknown: number;
};

/** Ratio limits: below LOW is too little, from WATCH extra care, from RISK too much at once. */
export const LOAD_LIMITS = { low: 0.8, watch: 1.3, risk: 1.5 } as const;

export function loadStatus(ratio: number): LoadStatus {
  if (ratio >= LOAD_LIMITS.risk) return "risk";
  if (ratio >= LOAD_LIMITS.watch) return "watch";
  if (ratio >= LOAD_LIMITS.low) return "good";
  return "low";
}

const STATUS_ORDER: Record<LoadStatus, number> = { risk: 0, watch: 1, low: 2, good: 3 };

function under13(dateOfBirth: string | null, now: number) {
  const age = ageOn(dateOfBirth, now);
  return age !== null && age < 13;
}

/*
 * Load this week: distance in the last 7 days (training and matches)
 * against a usual week, the average of the active weeks among the three
 * weeks before. Between 0.8 and 1.3 times a usual week is the healthy
 * zone; a jump of 50% or more is a common warning sign for overload.
 * Only players who were active in at least two of those three weeks are
 * compared, so players who share vests or come back after a break are not
 * judged on too little data. A jump also needs at least 2 km more than
 * usual. Sessions under review or rejected are left out.
 */
export function squadLoad(players: ClubPlayer[], matches: ClubMatch[], now = Date.now()): SquadLoad {
  const result: PlayerLoad[] = [];
  let unknown = 0;
  for (const player of players) {
    const own = matches.filter(
      (match) =>
        match.player_id === player.id &&
        match.match_date &&
        match.review_status !== "rejected" &&
        match.review_status !== "flagged"
    );
    const weekTotals = [0, 0, 0, 0];
    const activeWeeks = [false, false, false, false];
    for (const match of own) {
      const age = now - time(match.match_date!);
      if (age < 0 || age >= 28 * DAY) continue;
      const slot = Math.floor(age / (7 * DAY));
      weekTotals[slot] += num(match.distance_km) ?? 0;
      activeWeeks[slot] = true;
    }
    const earlierActive = activeWeeks.slice(1).filter(Boolean).length;
    const usual = earlierActive ? weekTotals.slice(1).reduce((sum, value) => sum + value, 0) / earlierActive : 0;
    if (earlierActive < 2 || usual <= 0) {
      unknown++;
      continue;
    }
    const current = weekTotals[0];
    const ratio = current / usual;
    // A jump needs at least 2 km more than usual; tiny weeks are never a risk.
    const status = current - usual < 2 && ratio >= LOAD_LIMITS.watch ? "good" : loadStatus(ratio);
    result.push({
      id: player.id,
      name: player.full_name || t("Unnamed player"),
      young: under13(player.date_of_birth, now),
      thisWeekKm: round1(current),
      usualWeekKm: round1(usual),
      ratio: Math.round(ratio * 100) / 100,
      status,
    });
  }
  result.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.ratio - a.ratio || a.name.localeCompare(b.name));
  return { players: result, unknown };
}

export type LoadFlag = {
  id: string;
  name: string;
  thisWeekKm: number;
  usualWeekKm: number;
  ratio: number;
};

/* Players whose running jumped by 50% or more this week. */
export function loadWatch(players: ClubPlayer[], matches: ClubMatch[], now = Date.now()): LoadFlag[] {
  return squadLoad(players, matches, now)
    .players.filter((player) => player.status === "risk")
    .map(({ id, name, thisWeekKm, usualWeekKm, ratio }) => ({ id, name, thisWeekKm, usualWeekKm, ratio }));
}

/* Names of the load statuses, in English for t(). */
export const LOAD_STATUS_NAMES: Record<LoadStatus, string> = {
  risk: "Risk",
  watch: "Watch out",
  good: "Good",
  low: "Too little",
};

/*
 * Training advice per load status, for the coach. General guidance, not a
 * medical opinion: with pain or complaints a physio or doctor decides.
 */
export function loadAdvice(status: LoadStatus): { title: string; tips: string[] } {
  switch (status) {
    case "risk":
      return {
        title: t("Too much at once"),
        tips: [
          t("Plan a lighter week: one or two easy sessions, fewer sprints and no extra running."),
          t("Next week, build up again by at most 10 to 20%."),
          t("Ask how the body feels. With pain or heavy legs: rest, and let a physio or doctor have a look."),
        ],
      };
    case "watch":
      return {
        title: t("A big step up"),
        tips: [
          t("Keep it steady: no extra sprints or fitness work on top of the programme."),
          t("Pay extra attention to recovery: sleep, food and drink, and a cool-down after training."),
        ],
      };
    case "low":
      return {
        title: t("Less than usual"),
        tips: [
          t("Ask why first: injury, illness, school, or no vest this week?"),
          t("If he is fit, add one extra session or a small-sided game, and build up step by step. Don't try to catch up all at once."),
        ],
      };
    default:
      return {
        title: t("In the healthy zone"),
        tips: [t("Follow the normal programme. Raising the load calmly, by about 5 to 10% a week, is fine.")],
      };
  }
}

/* Extra advice for players under 13. */
export const YOUNG_LOAD_TIP = "Under 13: keep the focus on fun, technique and playing. No extra fitness training.";
