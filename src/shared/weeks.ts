/*
 * Weeks and turns, copied from the website (lib/awards.ts and
 * lib/vestRhythm.ts) so the app counts weeks exactly the same way.
 */
const FIRST_MONDAY = Date.UTC(2024, 0, 1);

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

export function periodStart(week: string, periodWeeks: number) {
  const index = Math.floor((Date.parse(`${week}T00:00:00Z`) - FIRST_MONDAY) / (7 * 24 * 3600 * 1000));
  const start = Math.floor(index / periodWeeks) * periodWeeks;
  return addWeeks("2024-01-01", start);
}

/* How many weeks one turn lasts when a club rotates a few vests (lib/vestRhythm). */
export function rhythmWeeks(club: { vest_count: number | null; trainings_per_week: number | null; squad_size: number | null } | null) {
  const trainings = club?.trainings_per_week ?? null;
  if (!trainings) return 1;
  const vests = club?.vest_count ?? null;
  const squad = club?.squad_size ?? null;
  const share = vests && squad && squad > vests ? vests / squad : 1;
  const perWeek = trainings * share;
  return Math.min(4, Math.max(1, Math.ceil(1 / perWeek - 0.05)));
}
