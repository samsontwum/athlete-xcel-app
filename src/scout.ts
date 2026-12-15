import { supabase } from "./supabase";
import type { PerformanceRecord } from "./shared/performanceScore";
import { calculateScoutingProfile, discoveryScore, type ScoutingProfile } from "./shared/scoutingEngine";
import { calculatePositionStats } from "./shared/scoutFilters";
import { biggestGain, type Riser } from "./shared/risers";

/*
 * The scout mode of the app: the same data and the same rules as the
 * scout pages of the website. The database decides what a scout may see
 * (verified scouts only, trusted sessions only, no demo players), so the
 * app can never show more than the website.
 *
 * Players under 13 are never ranked or compared: they can only be found
 * by name or club, without scores (the same rule as the website).
 */

export type Decision = "shortlist" | "monitor" | "pass";

export type ScoutProfileRow = {
  id: string;
  full_name: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  position: string | null;
  secondary_position: string | null;
  current_club: string | null;
  league: string | null;
  profile_photo_url: string | null;
};

export type ScoutMatch = PerformanceRecord & {
  id: number;
  player_id: string;
  match_date: string | null;
  source: string | null;
  session_type?: string | null;
};

export type ScoutPlayer = {
  profile: ScoutProfileRow;
  scouting: ScoutingProfile;
  positionStats: Record<string, number>;
  matches: ScoutMatch[];
  /** Matches confirmed by a club (uploaded by the club, not by the player). */
  confirmed: number;
  decision: Decision | null;
  notes: string;
  updated: string | null;
  age: number | null;
};

export type ScoutWorld = { userId: string; verified: boolean; players: ScoutPlayer[] };

const DAY = 24 * 3600 * 1000;

export function ageOf(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age -= 1;
  return age;
}

export const isUnder13 = (player: ScoutPlayer) => player.age !== null && player.age < 13;

export async function loadScoutWorld(): Promise<ScoutWorld> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error("signin");

  const { data: me } = await supabase.from("profiles").select("role_verified").eq("id", userId).maybeSingle();
  const verified = me?.role_verified === true;

  const [profilesResult, matchesResult, decisionsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, date_of_birth, nationality, position, secondary_position, current_club, league, profile_photo_url")
      .eq("role", "player"),
    supabase.from("performance_data").select("*").order("match_date", { ascending: true }),
    supabase.from("scout_decisions").select("player_id, decision, notes, updated_at").eq("scout_id", userId),
  ]);
  if (profilesResult.error) throw profilesResult.error;

  const matchesOf = new Map<string, ScoutMatch[]>();
  for (const match of (matchesResult.data ?? []) as ScoutMatch[]) {
    matchesOf.set(match.player_id, [...(matchesOf.get(match.player_id) ?? []), match]);
  }
  const decisionOf = new Map(
    ((decisionsResult.data ?? []) as { player_id: string; decision: Decision; notes: string | null; updated_at: string }[]).map((row) => [
      row.player_id,
      row,
    ])
  );

  const players = ((profilesResult.data ?? []) as ScoutProfileRow[]).map((profile) => {
    const matches = matchesOf.get(profile.id) ?? [];
    const decision = decisionOf.get(profile.id);
    return {
      profile,
      scouting: calculateScoutingProfile(matches, profile.position, { dateOfBirth: profile.date_of_birth }),
      positionStats: calculatePositionStats(matches),
      matches,
      confirmed: matches.filter((match) => match.source && match.source !== "player").length,
      decision: decision?.decision ?? null,
      notes: decision?.notes?.trim() ?? "",
      updated: decision?.updated_at ?? null,
      age: ageOf(profile.date_of_birth),
    };
  });
  return { userId, verified, players };
}

/** Saves the decision and the note; the same row as on the website. */
export async function saveDecision(userId: string, playerId: string, decision: Decision, notes: string) {
  const { error } = await supabase.from("scout_decisions").upsert(
    { scout_id: userId, player_id: playerId, decision, notes: notes.trim() || null, updated_at: new Date().toISOString() },
    { onConflict: "scout_id,player_id" }
  );
  return !error;
}

export async function removeDecision(userId: string, playerId: string) {
  const { error } = await supabase.from("scout_decisions").delete().eq("scout_id", userId).eq("player_id", playerId);
  return !error;
}

/* ---------------------------------------------------------------- radar */

export type Radar = {
  newMatches: number;
  newMatchPlayers: number;
  following: number;
  rising: { player: ScoutPlayer; riser: Riser }[];
  activity: { player: ScoutPlayer; match: ScoutMatch }[];
  unseen: ScoutPlayer[];
  dropping: ScoutPlayer[];
};

export function radarOf(players: ScoutPlayer[], now = Date.now()): Radar {
  const weekAgo = new Date(now - 7 * DAY).toISOString().slice(0, 10);
  const twoWeeksAgo = new Date(now - 14 * DAY).toISOString().slice(0, 10);
  const thisWeek = players.flatMap((player) =>
    player.matches.filter((match) => match.source && match.source !== "player" && (match.match_date ?? "") >= weekAgo)
  );
  const followed = players.filter((player) => player.decision === "shortlist" || player.decision === "monitor");

  const rising = players
    .filter((player) => !isUnder13(player))
    .map((player) => ({ player, riser: biggestGain(player.matches) }))
    .filter((item): item is { player: ScoutPlayer; riser: Riser } => item.riser !== null)
    .sort((a, b) => b.riser.score - a.riser.score)
    .slice(0, 5);

  const activity = followed
    .map((player) => ({ player, match: player.matches.filter((match) => (match.match_date ?? "") >= twoWeeksAgo).pop() }))
    .filter((item): item is { player: ScoutPlayer; match: ScoutMatch } => Boolean(item.match))
    .sort((a, b) => String(b.match.match_date).localeCompare(String(a.match.match_date)))
    .slice(0, 5);

  const unseen = players
    .filter(
      (player) =>
        !player.decision &&
        !isUnder13(player) &&
        player.scouting.matches >= 3 &&
        player.scouting.performanceScore >= 70 &&
        player.scouting.developmentScore >= 70
    )
    .sort((a, b) => discoveryScore(b.scouting.development) - discoveryScore(a.scouting.development))
    .slice(0, 5);

  const dropping = followed
    .filter(
      (player) =>
        player.scouting.development.previous &&
        (player.scouting.development.rankingDirection === "Falling" || player.scouting.development.performanceChange <= -5)
    )
    .sort((a, b) => a.scouting.development.performanceChange - b.scouting.development.performanceChange)
    .slice(0, 5);

  return {
    newMatches: thisWeek.length,
    newMatchPlayers: new Set(thisWeek.map((match) => match.player_id)).size,
    following: followed.length,
    rising,
    activity,
    unseen,
    dropping,
  };
}

/* --------------------------------------------------------------- search */

export type SortBy = "fit" | "score" | "progress" | "hidden";
export type AgeFilter = "All" | "13-16" | "17-21" | "22+";

function inAge(player: ScoutPlayer, filter: AgeFilter) {
  if (filter === "All") return true;
  if (player.age === null) return false;
  if (filter === "13-16") return player.age >= 13 && player.age <= 16;
  if (filter === "17-21") return player.age >= 17 && player.age <= 21;
  return player.age >= 22;
}

/** The ranked results (never under 13) and, apart, players under 13 found by name or club. */
export function searchPlayers(
  players: ScoutPlayer[],
  { query, position, age, sort }: { query: string; position: string; age: AgeFilter; sort: SortBy }
) {
  const term = query.trim().toLowerCase();
  const textMatch = (player: ScoutPlayer) =>
    !term ||
    [player.profile.full_name, player.profile.current_club, player.profile.nationality, player.profile.position, player.profile.league].some(
      (field) => field?.toLowerCase().includes(term)
    );
  const ranked = players
    .filter((player) => !isUnder13(player))
    .filter(textMatch)
    .filter((player) => position === "All" || player.scouting.performance.position === position)
    .filter((player) => inAge(player, age))
    .filter((player) => sort !== "hidden" || player.decision === null);

  const few = (player: ScoutPlayer) => Number(player.scouting.matches < 3);
  if (sort === "score") ranked.sort((a, b) => few(a) - few(b) || b.scouting.performanceScore - a.scouting.performanceScore);
  else if (sort === "progress")
    ranked.sort(
      (a, b) =>
        Number(!a.scouting.development.previous) - Number(!b.scouting.development.previous) ||
        b.scouting.development.performanceChange - a.scouting.development.performanceChange
    );
  else if (sort === "hidden") ranked.sort((a, b) => discoveryScore(b.scouting.development) - discoveryScore(a.scouting.development));
  else ranked.sort((a, b) => b.scouting.scoutScore - a.scouting.scoutScore);

  const young =
    term.length >= 2
      ? players
          .filter(isUnder13)
          .filter(
            (player) =>
              (player.profile.full_name ?? "").toLowerCase().includes(term) ||
              (player.profile.current_club ?? "").toLowerCase().includes(term)
          )
          .sort((a, b) => (a.profile.full_name ?? "").localeCompare(b.profile.full_name ?? ""))
      : [];
  return { ranked, young };
}
