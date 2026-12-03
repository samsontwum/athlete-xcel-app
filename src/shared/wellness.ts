/* Copied from the website (lib/wellness.ts); keep the two the same. */
/*
 * The daily wellness check (moraalmeter): four questions, 1 = bad to
 * 5 = great. A player is compared with himself, never with others: what
 * matters is a drop against his own usual level.
 */

export type WellnessKey = "mood" | "sleep" | "energy" | "body";

export type WellnessCheck = {
  playerId: string;
  day: string;
  mood: number;
  sleep: number;
  energy: number;
  body: number;
  note: string | null;
};

export const WELLNESS_COLUMNS = "player_id, day, mood, sleep, energy, body, note";

export const QUESTIONS: { key: WellnessKey; question: string; short: string; labels: [string, string, string, string, string] }[] = [
  { key: "mood", question: "How do you feel?", short: "Mood", labels: ["Very bad", "Not good", "Okay", "Good", "Great"] },
  { key: "sleep", question: "How did you sleep?", short: "Sleep", labels: ["Very badly", "Badly", "Okay", "Well", "Very well"] },
  { key: "energy", question: "How fresh are you?", short: "Energy", labels: ["Exhausted", "Tired", "Okay", "Fresh", "Very fresh"] },
  { key: "body", question: "How does your body feel?", short: "Body", labels: ["A lot of pain", "Sore", "A bit stiff", "Good", "Top"] },
];

export function parseCheck(raw: unknown): WellnessCheck | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const value = (key: string) => {
    const n = Number(row[key]);
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  };
  const mood = value("mood");
  const sleep = value("sleep");
  const energy = value("energy");
  const body = value("body");
  if (typeof row.player_id !== "string" || typeof row.day !== "string" || !mood || !sleep || !energy || !body) return null;
  return {
    playerId: row.player_id,
    day: row.day.slice(0, 10),
    mood,
    sleep,
    energy,
    body,
    note: typeof row.note === "string" && row.note.trim() ? row.note.trim() : null,
  };
}

/** The day on the Belgian clock, as yyyy-mm-dd. */
export function belgianDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const average = (check: WellnessCheck) => (check.mood + check.sleep + check.energy + check.body) / 4;

/** Days in a row with a check-in, up to today (or yesterday, when today is still open). */
export function checkInStreak(days: string[], today: string) {
  const set = new Set(days);
  let day = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export type WellnessSignal = {
  latest: WellnessCheck;
  /** The player's usual level over the 28 days before, or null with fewer than 5 answers. */
  usual: number | null;
  /** Questions clearly below his usual level (or at 1 or 2 when he is usually fine). */
  low: WellnessKey[];
  /** The whole check is clearly lower than usual. */
  lower: boolean;
};

/*
 * The latest check-in (today or yesterday) against the player's own 28
 * days before. Lower than usual: the average is at least 0.8 below his
 * usual level, or a question is at 1 or 2 while he usually answers 3 or
 * more there. Fewer than 5 answers before: only very low answers count.
 */
export function wellnessSignal(checks: WellnessCheck[], today: string): WellnessSignal | null {
  const sorted = [...checks].sort((a, b) => b.day.localeCompare(a.day));
  const latest = sorted[0];
  if (!latest || latest.day < addDays(today, -1)) return null;
  const before = sorted.filter((check) => check.day < latest.day && check.day >= addDays(latest.day, -28));
  if (before.length < 5) {
    // No usual level yet: only very low answers count.
    const low = QUESTIONS.map((q) => q.key).filter((key) => latest[key] === 1);
    return { latest, usual: null, low, lower: average(latest) <= 2 };
  }
  const usualOf = (key: WellnessKey) => before.reduce((sum, check) => sum + check[key], 0) / before.length;
  const usual = before.reduce((sum, check) => sum + average(check), 0) / before.length;
  const low = QUESTIONS.map((q) => q.key).filter((key) => {
    const own = usualOf(key);
    return latest[key] <= own - 1.2 || (latest[key] <= 2 && own >= 3);
  });
  return { latest, usual, low, lower: average(latest) <= usual - 0.8 || low.length >= 2 };
}
