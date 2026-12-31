/* Copied from the website (lib/sessionMath.ts); keep the two the same. */
/*
 * Shared rules for turning sessions into comparable numbers, the way a
 * performance analyst does it:
 *  - matches and trainings are never mixed: a training asks less of a
 *    player, so it is not a "worse match";
 *  - volumes (distance, high intensity, sprint, accelerations) are per 90
 *    minutes, so a substitute is not compared with a full match;
 *  - per 90 from at least 20 minutes in total: fewer minutes are divided
 *    by 20, so a very short spell cannot be blown up into an extreme number;
 *  - top speed is a peak: the highest value, not an average. A peak above
 *    36 km/h is a measuring error and never counts.
 */

export const PER90_MIN_MINUTES = 20;

/** Faster than this is a GPS error, not a run (the same limit as the check on upload). */
export const MAX_CREDIBLE_KMH = 36;

/** A top speed that can be real, or null. */
export function credibleSpeed(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const speed = Number(value);
  return Number.isFinite(speed) && speed > 0 && speed <= MAX_CREDIBLE_KMH ? speed : null;
}

/**
 * Age in whole years on a day (today by default), by the calendar, so it
 * changes exactly on the birthday. Null without a usable date of birth.
 */
export function ageOn(dateOfBirth: string | null | undefined, on: string | number | Date = Date.now()): number | null {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  const day = new Date(on);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(day.getTime())) return null;
  let years = day.getUTCFullYear() - birth.getUTCFullYear();
  const months = day.getUTCMonth() - birth.getUTCMonth();
  if (months < 0 || (months === 0 && day.getUTCDate() < birth.getUTCDate())) years--;
  return years >= 0 && years <= 100 ? years : null;
}

type Row = {
  session_type?: string | null;
  minutes_played?: number | string | null;
  distance_km?: number | string | null;
  high_intensity_distance_km?: number | string | null;
  sprint_distance_km?: number | string | null;
  top_speed_kmh?: number | string | null;
  accelerations?: number | string | null;
  decelerations?: number | string | null;
};

export const isTrainingSession = (row: { session_type?: string | null }) => row.session_type === "training";

/** Matches only; when a player has no match at all, his trainings (and the caller can say so). */
export function matchesOrTrainings<T extends { session_type?: string | null }>(rows: T[]): { rows: T[]; trainingOnly: boolean } {
  const matches = rows.filter((row) => !isTrainingSession(row));
  return matches.length > 0 ? { rows: matches, trainingOnly: false } : { rows, trainingOnly: rows.length > 0 };
}

const num = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/*
 * Per 90 minutes over a list of sessions: the total of the value divided
 * by the minutes of the sessions that recorded it (at least 20 minutes
 * together). Sessions without minutes fall back to a plain average.
 */
export function per90(rows: Row[], field: keyof Row): number | null {
  const recorded = rows.filter((row) => num(row[field]) !== null);
  if (recorded.length === 0) return null;
  const timed = recorded.filter((row) => (num(row.minutes_played) ?? 0) > 0);
  if (timed.length > 0) {
    const total = timed.reduce((sum, row) => sum + (num(row[field]) ?? 0), 0);
    const minutes = timed.reduce((sum, row) => sum + (num(row.minutes_played) ?? 0), 0);
    return (total / Math.max(minutes, PER90_MIN_MINUTES)) * 90;
  }
  return recorded.reduce((sum, row) => sum + (num(row[field]) ?? 0), 0) / recorded.length;
}

export function peak(rows: Row[], field: keyof Row): number | null {
  const values = rows.map((row) => (field === "top_speed_kmh" ? credibleSpeed(row[field]) : num(row[field]))).filter((value): value is number => value !== null && value > 0);
  return values.length ? Math.max(...values) : null;
}

/*
 * Share of the match time he played: the average minutes per match
 * against 90, as a percentage (100 = always the full match). A real
 * "availability" needs the team's matches; this is what the vest knows.
 */
export function minutesShare(rows: Row[]): number {
  const minutes = rows.map((row) => num(row.minutes_played)).filter((value): value is number => value !== null && value > 0);
  if (minutes.length === 0) return 0;
  const average = minutes.reduce((sum, value) => sum + value, 0) / minutes.length;
  return Math.round(Math.min(100, (average / 90) * 100));
}

export type Per90Stats = {
  matches: number;
  minutes: number;
  distance: number;
  highIntensityDistance: number;
  sprintDistance: number;
  topSpeed: number;
  accelerations: number;
  decelerations: number;
  minutesShare: number;
};

/** The GPS numbers of a list of matches, per 90 minutes (top speed: the peak). */
export function per90Stats(rows: Row[]): Per90Stats {
  return {
    matches: rows.length,
    minutes: Math.round(rows.reduce((sum, row) => sum + (num(row.minutes_played) ?? 0), 0)),
    distance: per90(rows, "distance_km") ?? 0,
    highIntensityDistance: per90(rows, "high_intensity_distance_km") ?? 0,
    sprintDistance: per90(rows, "sprint_distance_km") ?? 0,
    topSpeed: peak(rows, "top_speed_kmh") ?? 0,
    accelerations: per90(rows, "accelerations") ?? 0,
    decelerations: per90(rows, "decelerations") ?? 0,
    minutesShare: minutesShare(rows),
  };
}
