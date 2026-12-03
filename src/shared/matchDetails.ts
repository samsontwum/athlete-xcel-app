/* Copied from the website (lib/matchDetails.ts); keep the two the same. */
/*
 * The short questions a player (or his trainer) can answer when a match
 * is uploaded: the result, home or away, the position he played, and his
 * own mark out of 10 with a note. All optional.
 *
 * The result and position are kept on the match. The mark and the note
 * are only for the player himself (match_reflections): never shown to
 * his club or scouts, and never part of a score. GPS numbers are never
 * touched.
 */

export const PLAYED_POSITIONS = ["Goalkeeper", "Centre Back", "Full Back", "Midfielder", "Winger", "Forward"] as const;
export type PlayedPosition = (typeof PLAYED_POSITIONS)[number];

export type MatchDetails = {
  teamScore: number | null;
  opponentScore: number | null;
  venue: "home" | "away" | null;
  position: PlayedPosition | null;
  /** The player's own mark, 1 to 10. Only he sees it. */
  rating: number | null;
  /** A short note for himself (max 280 characters). Only he sees it. */
  note: string | null;
};

export const NO_MATCH_DETAILS: MatchDetails = {
  teamScore: null,
  opponentScore: null,
  venue: null,
  position: null,
  rating: null,
  note: null,
};

const MAX_SCORE = 40;
export const MAX_NOTE = 280;

function whole(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}

/** Reads the questions from an upload form; anything unknown or out of range is left empty. */
export function readMatchDetails(get: (key: string) => unknown): MatchDetails {
  let teamScore = whole(get("teamScore"), 0, MAX_SCORE);
  let opponentScore = whole(get("opponentScore"), 0, MAX_SCORE);
  // Half a result is no result.
  if (teamScore === null || opponentScore === null) teamScore = opponentScore = null;
  const venue = get("venue");
  const position = String(get("position") ?? "");
  const note = String(get("note") ?? "").trim().slice(0, MAX_NOTE);
  return {
    teamScore,
    opponentScore,
    venue: venue === "home" || venue === "away" ? venue : null,
    position: (PLAYED_POSITIONS as readonly string[]).includes(position) ? (position as PlayedPosition) : null,
    rating: whole(get("rating"), 1, 10),
    note: note || null,
  };
}

/** Adds the answered questions to an upload form (empty ones are left out). */
export function appendMatchDetails(form: { append: (key: string, value: string) => void }, details: MatchDetails) {
  if (details.teamScore !== null && details.opponentScore !== null) {
    form.append("teamScore", String(details.teamScore));
    form.append("opponentScore", String(details.opponentScore));
  }
  if (details.venue) form.append("venue", details.venue);
  if (details.position) form.append("position", details.position);
  if (details.rating !== null) form.append("rating", String(details.rating));
  if (details.note?.trim()) form.append("note", details.note.trim().slice(0, MAX_NOTE));
}

export type MatchOutcome = "win" | "draw" | "loss";

export function matchOutcome(teamScore: number | null | undefined, opponentScore: number | null | undefined): MatchOutcome | null {
  if (teamScore === null || teamScore === undefined || opponentScore === null || opponentScore === undefined) return null;
  return teamScore > opponentScore ? "win" : teamScore < opponentScore ? "loss" : "draw";
}

/** The English label of a position group, for t(). */
export const POSITION_LABELS: Record<PlayedPosition, string> = {
  Goalkeeper: "Goalkeeper",
  "Centre Back": "Centre back",
  "Full Back": "Full back",
  Midfielder: "Midfielder",
  Winger: "Winger",
  Forward: "Striker",
};

/** The answers stored on a match row (and the player's own reflection, when loaded). */
export function readMatchRow(row: {
  team_score?: number | null;
  opponent_score?: number | null;
  venue?: string | null;
  played_position?: string | null;
  reflection?: { rating: number | null; note: string | null } | null;
}): MatchDetails {
  return readMatchDetails((key) =>
    ({
      teamScore: row.team_score,
      opponentScore: row.opponent_score,
      venue: row.venue,
      position: row.played_position,
      rating: row.reflection?.rating,
      note: row.reflection?.note,
    })[key]
  );
}
