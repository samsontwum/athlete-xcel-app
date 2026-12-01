/* Copied from the website (lib/vestRhythm.ts); keep the two the same. */
/*
 * How often a player gets a GPS vest. A club with 7 vests, 25 players and
 * 3 trainings a week gives each player a vest about once every 1.2
 * weeks. Streaks and awards follow that pace, so a player who waits for
 * their turn doesn't lose a streak or miss an award.
 */

export type ClubVests = {
  vestCount: number | null;
  trainingsPerWeek: number | null;
  squadSize: number | null;
};

export type Rhythm = {
  /** Length of one turn in weeks (1 = every week). */
  weeks: number;
  /** Sessions in a month for the "Ever present" award. */
  monthGoal: number;
  /** About how many sessions a player gets per week. */
  perWeek: number | null;
};

export const WEEKLY: Rhythm = { weeks: 1, monthGoal: 8, perWeek: null };

export function vestRhythm(club: ClubVests | null | undefined): Rhythm {
  const trainings = club?.trainingsPerWeek ?? null;
  if (!trainings) return WEEKLY;

  const vests = club?.vestCount ?? null;
  const squad = club?.squadSize ?? null;
  // Share of the squad that wears a vest at each training.
  const share = vests && squad && squad > vests ? vests / squad : 1;
  const perWeek = trainings * share;

  return {
    weeks: Math.min(4, Math.max(1, Math.ceil(1 / perWeek - 0.05))),
    // About 80% of the sessions a player can get in a month.
    monthGoal: Math.min(8, Math.max(2, Math.round(perWeek * 4.33 * 0.8))),
    perWeek: Math.round(perWeek * 10) / 10,
  };
}
