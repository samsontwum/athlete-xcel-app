/* Copied from the website (lib/levels.ts); keep the two the same. */
/*
 * The level a team plays at, from the Pro League down to 4th provincial,
 * and the youth levels. The same codes live in the database
 * (public.is_team_level). `tier` sorts them: 1 is the highest.
 * Short labels stay the same in every language; the long ones go through t().
 */

export type TeamLevel =
  | "pro1"
  | "pro2"
  | "nat1"
  | "div2"
  | "div3"
  | "p1"
  | "p2"
  | "p3"
  | "p4"
  | "youth_elite"
  | "youth_ip"
  | "youth_reg"
  | "youth_prov"
  | "reserves"
  | "other";

export const LEVELS: { code: TeamLevel; short: string; label: string; tier: number; youth?: boolean }[] = [
  { code: "pro1", short: "PL", label: "Pro League", tier: 1 },
  { code: "pro2", short: "CPL", label: "Challenger Pro League", tier: 2 },
  { code: "nat1", short: "N1", label: "National 1", tier: 3 },
  { code: "div2", short: "D2", label: "Division 2", tier: 4 },
  { code: "div3", short: "D3", label: "Division 3", tier: 5 },
  { code: "p1", short: "P1", label: "1st provincial", tier: 6 },
  { code: "p2", short: "P2", label: "2nd provincial", tier: 7 },
  { code: "p3", short: "P3", label: "3rd provincial", tier: 8 },
  { code: "p4", short: "P4", label: "4th provincial", tier: 9 },
  { code: "youth_elite", short: "Elite", label: "Youth elite", tier: 3, youth: true },
  { code: "youth_ip", short: "IP", label: "Youth interprovincial", tier: 5, youth: true },
  { code: "youth_reg", short: "Reg.", label: "Youth regional", tier: 7, youth: true },
  { code: "youth_prov", short: "Prov.", label: "Youth provincial", tier: 8, youth: true },
  { code: "reserves", short: "Res.", label: "Reserves", tier: 10 },
  { code: "other", short: "–", label: "Other", tier: 11 },
];

const BY_CODE = new Map(LEVELS.map((level) => [level.code, level]));

export function isTeamLevel(value: unknown): value is TeamLevel {
  return typeof value === "string" && BY_CODE.has(value as TeamLevel);
}

export function levelInfo(code: string | null | undefined) {
  return code ? (BY_CODE.get(code as TeamLevel) ?? null) : null;
}

/** "P3" */
export function levelShort(code: string | null | undefined) {
  return levelInfo(code)?.short ?? null;
}

/** The football season of a day: from 1 July, as "2026-27". */
export function seasonOf(day: Date | string = new Date()) {
  const date = typeof day === "string" ? new Date(`${day.slice(0, 10)}T12:00:00Z`) : day;
  const year = date.getUTCFullYear();
  const start = date.getUTCMonth() >= 6 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** "26/27" for "2026-27". */
export function seasonShort(season: string) {
  return /^\d{4}-\d{2}$/.test(season) ? `${season.slice(2, 4)}/${season.slice(5)}` : season;
}

/** Highest and lowest level among the codes given (youth levels counted too). */
export function levelRange(codes: (string | null | undefined)[]) {
  const known = codes.map(levelInfo).filter((level): level is NonNullable<ReturnType<typeof levelInfo>> => Boolean(level) && level!.code !== "other");
  if (!known.length) return null;
  const sorted = [...known].sort((a, b) => a.tier - b.tier);
  return { highest: sorted[0], lowest: sorted[sorted.length - 1] };
}
