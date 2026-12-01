import { WEEKLY, type Rhythm } from "./vestRhythm";
import { t } from "../i18n";

/* Copied from the website (lib/awards.ts); keep the two the same. */

/* Age groups and the age rule from lib/performanceScore.ts. */
export type AgeGroup = "Under 13" | "13-16" | "17-21" | "22+" | "Unknown";

export function ageGroupOf(dateOfBirth: string | null | undefined): AgeGroup {
  if (!dateOfBirth) return "Unknown";
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return "Unknown";
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age -= 1;
  if (age >= 5 && age < 13) return "Under 13";
  if (age >= 13 && age <= 16) return "13-16";
  if (age >= 17 && age <= 21) return "17-21";
  if (age >= 22) return "22+";
  return "Unknown";
}

type PerformanceRecord = {
  match_date?: string | null;
  top_speed_kmh?: number | null;
  distance_km?: number | null;
  sprint_distance_km?: number | null;
};

/*
 * Awards a player works towards, with limits that fit their age group,
 * so a U13 player can earn them as well as an adult. Calculated from the
 * player's sessions; nothing is stored.
 *
 * Speed limits follow the youth research used for the scores
 * (peak match speed about 23 km/h at U13 and 27 km/h at U17).
 */

type Session = Pick<PerformanceRecord, "match_date" | "top_speed_kmh" | "distance_km" | "sprint_distance_km">;


type Limits = { speed: number; distanceKm: number; sprintKm: number };

const LIMITS: Record<AgeGroup, Limits> = {
  "Under 13": { speed: 23, distanceKm: 4.5, sprintKm: 0.1 },
  "13-16": { speed: 26, distanceKm: 6, sprintKm: 0.2 },
  "17-21": { speed: 29, distanceKm: 7.5, sprintKm: 0.3 },
  "22+": { speed: 30, distanceKm: 8.5, sprintKm: 0.35 },
  Unknown: { speed: 29, distanceKm: 7.5, sprintKm: 0.3 },
};

const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Number(value));

function byDate(sessions: Session[]) {
  return [...sessions]
    .filter((session) => session.match_date)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
}

/* Monday of the week of a date, as YYYY-MM-DD. */
export function weekStart(value: string | Date) {
  const date = new Date(value);
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day);
  return date.toISOString().slice(0, 10);
}

export function addWeeks(week: string, count: number) {
  const date = new Date(`${week}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count * 7);
  return date.toISOString().slice(0, 10);
}

export type Streak = {
  /** Turns in a row with at least one session, up to this turn. */
  current: number;
  best: number;
  /** The last 8 turns, oldest first; the last one is the current turn. */
  weeks: { week: string; active: boolean }[];
  activeThisWeek: boolean;
  /** Length of one turn in weeks: 1 = every week; more when vests rotate. */
  periodWeeks: number;
};

// A Monday, used to count turns of several weeks the same way for everyone.
const FIRST_MONDAY = Date.UTC(2024, 0, 1);

/* Start (a Monday) of the turn a week belongs to. */
export function periodStart(week: string, periodWeeks: number) {
  const index = Math.floor((Date.parse(`${week}T00:00:00Z`) - FIRST_MONDAY) / (7 * 24 * 3600 * 1000));
  const start = Math.floor(index / periodWeeks) * periodWeeks;
  return addWeeks("2024-01-01", start);
}

export function calculateStreak(sessions: Session[], today = new Date(), periodWeeks = 1): Streak {
  const span = Math.max(1, Math.round(periodWeeks));
  const active = new Set(byDate(sessions).map((session) => periodStart(weekStart(String(session.match_date)), span)));
  const thisTurn = periodStart(weekStart(today), span);

  // A streak stays alive during the current turn until it ends.
  let cursor = active.has(thisTurn) ? thisTurn : addWeeks(thisTurn, -span);
  let current = 0;
  while (active.has(cursor)) {
    current++;
    cursor = addWeeks(cursor, -span);
  }

  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const turn of [...active].sort()) {
    run = previous && addWeeks(previous, span) === turn ? run + 1 : 1;
    best = Math.max(best, run);
    previous = turn;
  }

  const weeks = Array.from({ length: 8 }, (_, index) => {
    const week = addWeeks(thisTurn, (index - 7) * span);
    return { week, active: active.has(week) };
  });

  return { current, best, weeks, activeThisWeek: active.has(thisTurn), periodWeeks: span };
}

/* "week" or "turn", for texts about a streak. */
export function streakUnit(streak: Pick<Streak, "periodWeeks">, count: number) {
  const word = streak.periodWeeks > 1 ? "turn" : "week";
  return `${word}${count === 1 ? "" : "s"}`;
}

/* "3 weeks to go" or "3 turns to go", for the streak award. */
function streakLeft(rotating: boolean, count: number) {
  if (rotating) return count === 1 ? t("1 turn to go") : t("{count} turns to go", { count });
  return count === 1 ? t("1 week to go") : t("{count} weeks to go", { count });
}

/* First date a running value reached the goal. */
function firstReached(sessions: Session[], value: (session: Session) => number | null, goal: number) {
  for (const session of byDate(sessions)) {
    const v = value(session);
    if (v !== null && v >= goal - 1e-9) return String(session.match_date);
  }
  return null;
}

function best(sessions: Session[], value: (session: Session) => number | null) {
  return sessions.reduce((max, session) => Math.max(max, value(session) ?? 0), 0);
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/* What is left, rounded up so it never shows 0.0 while a medal is still open. */
const gap = (goal: number, value: number) => Math.max(0.1, Math.ceil((goal - value) * 10 - 1e-6) / 10).toFixed(1);

/*
 * Medals. Every award is a ladder of three medals: bronze, silver and
 * gold. Only sessions that count (club uploads and checked GPS files)
 * are passed in, so a medal is always earned on measured data.
 */
export type Medal = "bronze" | "silver" | "gold";
export const MEDALS: Medal[] = ["bronze", "silver", "gold"];
/* English names, to pass through t(). */
export const MEDAL_NAMES: Record<Medal, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold" };

export type Award = {
  id: string;
  title: string;
  /** What you have to do for the next medal, in a few words. */
  how: string;
  /** Medals earned on this ladder, 0 to 3. */
  tier: number;
  /** At least the bronze medal. */
  earned: boolean;
  /** All three medals. */
  complete: boolean;
  /** Date of the latest medal, when known. */
  earnedOn: string | null;
  /** The medal you are working towards; null when gold is earned. */
  next: Medal | null;
  /** 0 to 1, towards the next medal. */
  progress: number;
  /** "0.9 km/h to go"; empty when gold is earned. */
  left: string;
};

type Ladder = {
  id: string;
  title: string;
  goals: [number, number, number];
  /** Best or total value so far; decides the medals. */
  value: number;
  how: (goal: number) => string;
  left: (goal: number) => string;
  reachedOn: (goal: number) => string | null;
  /** Progress towards a goal; by default from the previous medal. */
  progress?: (goal: number, from: number) => number;
};

function climb(ladder: Ladder): Award {
  const tier = ladder.goals.filter((goal) => ladder.value >= goal - 1e-9).length;
  const complete = tier === 3;
  const goal = ladder.goals[Math.min(tier, 2)];
  const from = tier > 0 ? ladder.goals[tier - 1] : 0;
  const progress = complete
    ? 1
    : ladder.progress
      ? ladder.progress(goal, from)
      : (ladder.value - from) / Math.max(1e-9, goal - from);
  return {
    id: ladder.id,
    title: ladder.title,
    how: ladder.how(goal),
    tier,
    earned: tier > 0,
    complete,
    earnedOn: tier > 0 ? ladder.reachedOn(ladder.goals[tier - 1]) : null,
    next: complete ? null : MEDALS[tier],
    progress: round1(clamp01(progress) * 100) / 100,
    left: complete ? "" : ladder.left(goal),
  };
}

/* Turns in a row with a session, as they happened: the date the run reached each length. */
function streakDates(sessions: Session[], periodWeeks: number) {
  const reached = new Map<number, string>();
  let run = 0;
  let previous: string | null = null;
  for (const session of byDate(sessions)) {
    const turn = periodStart(weekStart(String(session.match_date)), periodWeeks);
    if (turn === previous) continue;
    run = previous && addWeeks(previous, periodWeeks) === turn ? run + 1 : 1;
    previous = turn;
    if (!reached.has(run)) reached.set(run, String(session.match_date));
  }
  return reached;
}

export function calculateAwards(
  sessions: Session[],
  ageGroup: AgeGroup = "Unknown",
  today = new Date(),
  rhythm: Rhythm = WEEKLY
): Award[] {
  const limits = LIMITS[ageGroup] ?? LIMITS.Unknown;
  const ordered = byDate(sessions);
  const count = ordered.length;
  const streak = calculateStreak(ordered, today, rhythm.weeks);
  const rotating = streak.periodWeeks > 1;

  const topSpeed = (session: Session) => num(session.top_speed_kmh);
  const distance = (session: Session) => num(session.distance_km);
  const sprintKm = (session: Session) => num(session.sprint_distance_km);

  const awards: Award[] = [];

  // Fastest in one session; gold is the limit for the age group.
  const speedTop = best(ordered, topSpeed);
  awards.push(
    climb({
      id: "speed_elite",
      title: t("Speed elite"),
      goals: [limits.speed - 4, limits.speed - 2, limits.speed],
      value: speedTop,
      how: (goal) => t("Reach {speed} km/h in one session", { speed: goal }),
      left: (goal) => t("{value} {unit} to go", { value: gap(goal, speedTop), unit: "km/h" }),
      reachedOn: (goal) => firstReached(ordered, topSpeed, goal),
    })
  );

  // Distance in one session.
  const distanceTop = best(ordered, distance);
  awards.push(
    climb({
      id: "engine",
      title: t("Box to Box"),
      goals: [roundTo(limits.distanceKm * 0.6, 0.5), roundTo(limits.distanceKm * 0.8, 0.5), limits.distanceKm],
      value: distanceTop,
      how: (goal) => t("Run {distance} km in one session", { distance: goal }),
      left: (goal) => t("{value} {unit} to go", { value: gap(goal, distanceTop), unit: "km" }),
      reachedOn: (goal) => firstReached(ordered, distance, goal),
    })
  );

  // Sprint distance in one session, shown in metres.
  const sprintTop = best(ordered, sprintKm);
  const sprintGoals = [0.4, 0.7, 1].map((share) => roundTo(limits.sprintKm * 1000 * share, 10) / 1000) as [number, number, number];
  awards.push(
    climb({
      id: "sprinter",
      title: t("Sprinter"),
      goals: sprintGoals,
      value: sprintTop,
      how: (goal) => t("Sprint {metres} m in one session", { metres: Math.round(goal * 1000) }),
      left: (goal) => t("{metres} m to go", { metres: Math.max(1, Math.ceil((goal - sprintTop) * 1000 - 1e-6)) }),
      reachedOn: (goal) => firstReached(ordered, sprintKm, goal),
    })
  );

  // Kilometres over all sessions together; silver is a marathon.
  let total = 0;
  const totals = ordered.map((session) => {
    total += distance(session) ?? 0;
    return { date: String(session.match_date), total };
  });
  awards.push(
    climb({
      id: "distance_total",
      title: t("Kilometre eater"),
      goals: [10, 42.2, 100],
      value: total,
      how: (goal) => t("Run {distance} km in total", { distance: goal }),
      left: (goal) => t("{value} {unit} to go", { value: gap(goal, total), unit: "km" }),
      reachedOn: (goal) => totals.find((row) => row.total >= goal - 1e-9)?.date ?? null,
    })
  );

  // Number of sessions.
  awards.push(
    climb({
      id: "sessions",
      title: t("Regular"),
      goals: [1, 10, 25],
      value: count,
      how: (goal) => (goal === 1 ? t("Add your first session") : t("Add {goal} sessions", { goal })),
      left: (goal) => (goal - count === 1 ? t("1 session to go") : t("{count} sessions to go", { count: goal - count })),
      reachedOn: (goal) => (count >= goal ? String(ordered[goal - 1].match_date) : null),
    })
  );

  // Weeks (or turns, when vests rotate) in a row with a session.
  const streakReached = streakDates(ordered, streak.periodWeeks);
  awards.push(
    climb({
      id: "streak",
      title: t("Streak"),
      goals: [4, 8, 12],
      value: streak.best,
      how: (goal) =>
        rotating
          ? t("A session in each turn of {weeks} weeks, {count} times in a row", { weeks: streak.periodWeeks, count: goal })
          : t("A session every week for {count} weeks", { count: goal }),
      // A longer streak needs a new run, so count the current one.
      left: (goal) => streakLeft(rotating, Math.max(0, goal - streak.current)),
      progress: (goal) => streak.current / goal,
      reachedOn: (goal) => streakReached.get(goal) ?? null,
    })
  );

  // Months with enough sessions.
  const goal = rhythm.monthGoal;
  const perMonth = new Map<string, number>();
  const fullMonths: string[] = [];
  ordered.forEach((session) => {
    const month = String(session.match_date).slice(0, 7);
    const sessionsInMonth = (perMonth.get(month) ?? 0) + 1;
    perMonth.set(month, sessionsInMonth);
    if (sessionsInMonth === goal) fullMonths.push(String(session.match_date));
  });
  const thisMonth = today.toISOString().slice(0, 7);
  const monthNow = perMonth.get(thisMonth) ?? 0;
  const thisMonthFull = monthNow >= goal;
  awards.push(
    climb({
      id: "ever_present",
      title: t("Ever present"),
      goals: [1, 3, 6],
      value: fullMonths.length,
      how: (months) =>
        months === 1
          ? t("{goal} sessions in one month", { goal })
          : t("{goal} sessions in one month, in {months} different months", { goal, months }),
      left: (months) => {
        if (!thisMonthFull) {
          const sessionsLeft = goal - monthNow;
          return sessionsLeft === 1 ? t("1 session this month") : t("{count} sessions this month", { count: sessionsLeft });
        }
        const monthsLeft = months - fullMonths.length;
        return monthsLeft === 1 ? t("1 more month") : t("{count} more months", { count: monthsLeft });
      },
      progress: (months) => (fullMonths.length + (thisMonthFull ? 0 : monthNow / goal)) / months,
      reachedOn: (months) => fullMonths[months - 1] ?? null,
    })
  );

  return awards;
}

/* The medal closest to being earned, to show on the home page. */
export function nextAward(awards: Award[]) {
  return [...awards].filter((award) => !award.complete).sort((a, b) => b.progress - a.progress || a.tier - b.tier)[0] ?? null;
}

/* Medals earned and medals in total. */
export function medalCount(awards: Award[]) {
  return { earned: awards.reduce((sum, award) => sum + award.tier, 0), total: awards.length * MEDALS.length };
}

/* Medals earned in the last two weeks, to mark as new. */
export function isNewMedal(award: Award, today = new Date()) {
  if (!award.earnedOn) return false;
  const days = (today.getTime() - new Date(`${award.earnedOn}T12:00:00Z`).getTime()) / (24 * 3600 * 1000);
  return days >= -1 && days <= 14;
}
