/* Copied from the website (lib/clubData.ts); keep the two the same. */
import { supabase } from "../supabase";
import { dateLocale } from "../i18n";
import {
  calculatePerformanceScore,
  getAgeGroup,
  type PerformanceRecord,
} from "./performanceScore";
import { ageOn } from "./sessionMath";
import { sortTeams, type ClubTeam } from "./teams";

/*
 * Everything the club pages need about the signed-in owner's club:
 * the club, its players and their match data.
 */

export type ClubInfo = {
  id: string;
  name: string;
  type: string | null;
  logo_url: string | null;
  player_limit: number | null;
  /** GPS vests shared between the players; null when every player has one. */
  vest_count?: number | null;
  trainings_per_week?: number | null;
  /** The club in the Belgian list this account is linked to. */
  football_club_id?: string | null;
  /** A demo club: its managed players are example players, only visible to the club itself. */
  is_demo?: boolean | null;
  /** When it was proven that this account really is the linked club; null: not yet. */
  ownership_verified_at?: string | null;
  ownership_method?: "email" | "document" | "admin" | null;
};

export type ClubPlayer = {
  id: string;
  full_name: string | null;
  position: string | null;
  date_of_birth: string | null;
  profile_photo_url: string | null;
  /** Set while the academy manages this profile (player has no login yet). */
  managed_by_club: string | null;
  access_sent_at: string | null;
  /** The team of the club this player plays in (football_teams). */
  football_team_id?: string | null;
};

export type ClubMatch = PerformanceRecord & {
  id: string;
  player_id: string;
  source: string | null;
  match_date: string | null;
  opponent?: string | null;
  opponent_club_id?: string | null;
  team_score?: number | null;
  opponent_score?: number | null;
  venue?: string | null;
  played_position?: string | null;
  /** Level of the player's team on the day (lib/levels). */
  team_level?: string | null;
  /** "match" or "training"; empty for older rows (counted as match). */
  session_type?: string | null;
  /** Data trust (see lib/dataTrust): "gps_file" or "table". */
  origin?: string | null;
  /** "ok", "flagged", "approved" or "rejected". */
  review_status?: string | null;
  /** Which way the team attacked in the first half (lib/pitchHalves), once confirmed. */
  attack_direction?: string | null;
};

export type ClubRole = "owner" | "trainer" | "staff";

/** The role behind a club_members row that is not a player. */
export function clubRoleOf(row: { role: string; is_trainer?: boolean | null }): ClubRole {
  if (row.role !== "staff") return "owner";
  return row.is_trainer ? "trainer" : "staff";
}

/** The teams a trainer or staff member works with; empty means the whole club. */
function teamIdsOf(row: { role: string; team_ids?: string[] | null }): string[] {
  return row.role === "staff" ? (row.team_ids ?? []) : [];
}

/** The club itself, or a trainer with his own team. */
export function managesPlayers(row: { role: string; is_trainer?: boolean | null; team_ids?: string[] | null }) {
  const role = clubRoleOf(row);
  return role === "owner" || (role === "trainer" && teamIdsOf(row).length > 0);
}

export type ClubAccess = {
  role: ClubRole;
  /** The club itself, or a trainer with his own team: edits profiles and calls up players. */
  manages: boolean;
};

/** What the signed-in user is in the club, or null without a club. */
export async function loadClubAccess(): Promise<ClubAccess | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("club_members")
    .select("*")
    .eq("user_id", user.id)
    .neq("role", "player")
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return { role: clubRoleOf(data), manages: managesPlayers(data) };
}

export type TeamVests = { vest_count: number | null; trainings_per_week: number | null };

export type ClubContext = {
  club: ClubInfo;
  players: ClubPlayer[];
  matches: ClubMatch[];
  /** Places left (players and open call-ups count), or null without a limit. */
  freePlaces: number | null;
  /** "owner" is the club itself; a "trainer" can invite staff; "staff" can see and upload but not manage. */
  memberRole: ClubRole;
  /** The club's listed teams, youngest first; empty when the club has none linked. Only their own for a trainer or staff member with teams. */
  teams?: ClubTeam[];
  /** The teams this trainer or staff member works with; null or empty for the whole club. */
  myTeams?: ClubTeam[] | null;
  /** The club itself, or a trainer with his own team: edits profiles and calls up players. */
  manages?: boolean;
  /** Vests and trainings per team, for teams with their own settings. */
  teamVests?: Record<string, TeamVests>;
  /** These players use GPS vests: settings filled in, a vest linked or a GPS file uploaded. */
  hasVests?: boolean;
};

export async function loadClubContext(): Promise<ClubContext> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please sign in again.");

  const { data: membership, error: membershipError } = await supabase
    .from("club_members")
    .select("*")
    .eq("user_id", user.id)
    .neq("role", "player")
    .limit(1)
    .maybeSingle();

  if (membershipError) throw membershipError;
  if (!membership) throw new Error("No club is connected to this account yet.");
  const memberRole = clubRoleOf(membership);

  const { data: club, error: clubError } = await supabase
    .from("clubs")
    .select("*")
    .eq("id", membership.club_id)
    .single();
  if (clubError) throw clubError;

  const { data: members, error: membersError } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", membership.club_id)
    .eq("role", "player");
  if (membersError) throw membersError;

  const { data: free, error: freeError } = await supabase.rpc("club_free_places", {
    check_club_id: membership.club_id,
  });
  const freePlaces = typeof free === "number" ? Math.max(0, free) : null;
  // No free-places number at all means no limit: the club has Club Pro.
  if (!freeError && free === null) (club as ClubInfo).player_limit = null;

  const footballClubId = (club as ClubInfo).football_club_id;
  const teams: ClubTeam[] = [];
  if (footballClubId) {
    const { data: teamRows } = await supabase
      .from("football_teams")
      .select("id, name")
      .eq("football_club_id", footballClubId)
      .eq("status", "listed");
    teams.push(...sortTeams((teamRows ?? []) as ClubTeam[]));
  }

  const teamIds = teamIdsOf(membership);
  const myTeams = teamIds.length ? teams.filter((team) => teamIds.includes(team.id)) : null;
  const [{ data: vestRows }, { count: linkedVests }] = await Promise.all([
    supabase.from("team_vests").select("football_team_id, vest_count, trainings_per_week").eq("club_id", membership.club_id),
    supabase.from("vest_assignments").select("label", { count: "exact", head: true }).eq("club_id", membership.club_id),
  ]);
  const teamVests: Record<string, TeamVests> = Object.fromEntries(
    (vestRows ?? []).map((row) => [row.football_team_id as string, { vest_count: row.vest_count, trainings_per_week: row.trainings_per_week }])
  );
  // A trainer with one team works with the vests of that team, not those of the club.
  if (myTeams) {
    const own = myTeams.length === 1 ? teamVests[myTeams[0].id] : undefined;
    (club as ClubInfo).vest_count = own?.vest_count ?? null;
    (club as ClubInfo).trainings_per_week = own?.trainings_per_week ?? null;
  }
  const vestsSet = (row: TeamVests | ClubInfo) => Boolean(row.vest_count || row.trainings_per_week);
  const shared = {
    club: club as ClubInfo,
    freePlaces,
    memberRole,
    teams: myTeams ?? teams,
    myTeams,
    manages: managesPlayers(membership),
    teamVests,
  };
  const vestsKnown = Boolean(linkedVests) || vestsSet(club as ClubInfo) || Object.values(teamVests).some(vestsSet);

  const ids = (members ?? []).map((member) => member.user_id as string);
  if (ids.length === 0) {
    return { ...shared, players: [], matches: [], hasVests: vestsKnown };
  }

  const [{ data: players, error: playersError }, { data: matches, error: matchesError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, position, date_of_birth, profile_photo_url, managed_by_club, access_sent_at, football_team_id")
        .in("id", ids),
      supabase
        .from("performance_data")
        .select("*")
        .in("player_id", ids)
        .order("match_date", { ascending: true }),
    ]);

  if (playersError) throw playersError;
  if (matchesError) throw matchesError;

  const sessions = (matches ?? []) as ClubMatch[];
  return {
    ...shared,
    players: ((players ?? []) as ClubPlayer[]).sort((a, b) =>
      (a.full_name ?? "").localeCompare(b.full_name ?? "")
    ),
    matches: sessions,
    hasVests: vestsKnown || sessions.some((session) => session.origin === "gps_file"),
  };
}

/** The same club with only the players, sessions and vests of one team. */
export function contextOfTeam(context: ClubContext, teamId: string): ClubContext {
  const players = context.players.filter((player) => player.football_team_id === teamId);
  const ids = new Set(players.map((player) => player.id));
  const vests = context.teamVests?.[teamId];
  return {
    ...context,
    club: { ...context.club, vest_count: vests?.vest_count ?? null, trainings_per_week: vests?.trainings_per_week ?? null },
    players,
    matches: context.matches.filter((match) => ids.has(match.player_id)),
  };
}

/** "KSK Knesselare", or "KSK Knesselare · U16" for a trainer or staff member of that team. */
export function clubLine(context: ClubContext | null) {
  if (!context) return " ";
  return [context.club.name, ...(context.myTeams?.length ? [context.myTeams.map((team) => team.name).join(", ")] : [])].join(" · ");
}

export function playerScore(player: ClubPlayer, sessions: ClubMatch[]) {
  // Rejected sessions never count.
  const matches = sessions.filter((session) => session.review_status !== "rejected");
  if (matches.length === 0) return null;
  const score = calculatePerformanceScore(matches, player.position, {
    dateOfBirth: player.date_of_birth,
  });
  return score.components.length > 0 ? score : null;
}

export function ageGroupLabel(dateOfBirth: string | null, now: number) {
  const group = getAgeGroup(ageOn(dateOfBirth, now));
  return group === "Unknown" ? null : group.replace("-", "–");
}

export function isConfirmed(match: ClubMatch) {
  return Boolean(match.source) && match.source !== "player";
}

export function initialsOf(name: string | null | undefined) {
  return (
    (name ?? "")
      .split(/\s+/)
      .filter((part) => /[a-z0-9]/i.test(part))
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join("") || "?"
  );
}

export function formatDay(value: string | null) {
  if (!value) return "–";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(dateLocale(), { day: "numeric", month: "short" }).format(date);
}
