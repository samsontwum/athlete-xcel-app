/* Copied from the website (lib/playerBio.ts); keep the two the same. */
import { isTeamLevel, type TeamLevel } from "./levels";
/*
 * The player's biography: who he is next to the numbers. Strengths are
 * self-reported and always shown apart from measured GPS data.
 * Database checks: supabase/migrations/20261018_player_bio.sql.
 */

export const STRENGTHS = [
  "pace",
  "dribbling",
  "passing",
  "finishing",
  "heading",
  "tackling",
  "vision",
  "stamina",
  "leadership",
  "two_footed",
  "positioning",
  "crossing",
  "work_rate",
  "first_touch",
  "shot_stopping",
  "distribution",
] as const;

export type Strength = (typeof STRENGTHS)[number];

/** English names, to pass through t(). */
export const STRENGTH_NAMES: Record<Strength, string> = {
  pace: "Pace",
  dribbling: "Dribbling",
  passing: "Passing",
  finishing: "Finishing",
  heading: "Heading",
  tackling: "Tackling",
  vision: "Vision",
  stamina: "Stamina",
  leadership: "Leadership",
  two_footed: "Two-footed",
  positioning: "Positioning",
  crossing: "Crossing",
  work_rate: "Work rate",
  first_touch: "First touch",
  shot_stopping: "Shot stopping",
  distribution: "Distribution",
};

export const MAX_STRENGTHS = 3;
export const MAX_LANGUAGES = 6;
export const MAX_CAREER = 10;
export const BIO_LIMIT = 600;
export const AMBITION_LIMIT = 240;

/** Positions offered as suggestions; any text is still allowed. */
export const POSITION_SUGGESTIONS = [
  "Goalkeeper",
  "Centre Back",
  "Full Back",
  "Defensive Midfielder",
  "Central Midfielder",
  "Attacking Midfielder",
  "Winger",
  "Striker",
];

/** level: the level the team played at (lib/levels), as the player says. */
export type CareerRow = { club: string; from: number | null; to: number | null; level?: TeamLevel | null };

export function isStrength(value: unknown): value is Strength {
  return typeof value === "string" && (STRENGTHS as readonly string[]).includes(value);
}

export function parseStrengths(value: unknown): Strength[] {
  return Array.isArray(value) ? value.filter(isStrength).slice(0, MAX_STRENGTHS) : [];
}

export function parseLanguages(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, MAX_LANGUAGES)
    : [];
}

/* "English, Twi" typed by the player, to a clean list. */
export function languagesFromText(text: string) {
  const seen = new Set<string>();
  return text
    .split(/[,;/]/)
    .map((item) => item.trim().slice(0, 30))
    .filter((item) => {
      const key = item.toLowerCase();
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_LANGUAGES);
}

const year = (value: unknown) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1990 && number <= 2100 ? number : null;
};

export function parseCareer(value: unknown): CareerRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => {
      const item = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
      const club = typeof item.club === "string" ? item.club.trim().slice(0, 60) : "";
      return { club, from: year(item.from), to: year(item.to), level: isTeamLevel(item.level) ? item.level : null };
    })
    .filter((row) => row.club !== "")
    .slice(0, MAX_CAREER);
}

/* Newest first: open spells, then by end and start year. */
export function sortCareer(rows: CareerRow[]) {
  return [...rows].sort((a, b) => (b.to ?? 9999) - (a.to ?? 9999) || (b.from ?? 0) - (a.from ?? 0));
}

/* "2022 – 2024", "2024 – now" or "" */
export function careerYears(row: CareerRow, now: string) {
  if (row.from && row.to) return row.from === row.to ? String(row.from) : `${row.from} – ${row.to}`;
  if (row.from) return `${row.from} – ${now}`;
  if (row.to) return `– ${row.to}`;
  return "";
}

/* Height and weight typed in a form: a whole number in a sensible range, or null. */
export function measure(text: string, min: number, max: number) {
  const number = Math.round(Number(text.replace(",", ".")));
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}
