/* Copied from the website (lib/clubData.ts); keep the two the same. */
import { supabase } from "../supabase";
import { locale } from "../i18n";

const dateLocale = () => locale;
import {
  calculatePerformanceScore,
  getAgeGroup,
  type PerformanceRecord,
} from "./performanceScore";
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

export type ClubContext = {
  club: ClubInfo;
  players: ClubPlayer[];
  matches: ClubMatch[];
  /** Places left (players and open call-ups count), or null without a limit. */
  freePlaces: number | null;
  /** "owner" runs the club; "staff" can see and upload but not manage. */
  memberRole: "owner" | "staff";
  /** The club's listed teams, youngest first; empty when the club has none linked. */
  teams?: ClubTeam[];
};

export async function loadClubContext(): Promise<ClubContext> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please sign in again.");

  const { data: membership, error: membershipError } = await supabase
    .from("club_members")
    .select("club_id, role")
    .eq("user_id", user.id)
    .neq("role", "player")
    .limit(1)
    .maybeSingle();

  if (membershipError) throw membershipError;
  if (!membership) throw new Error("No club is connected to this account yet.");
  const memberRole: "owner" | "staff" = membership.role === "staff" ? "staff" : "owner";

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

  const ids = (members ?? []).map((member) => member.user_id as string);
  if (ids.length === 0) {
    return { club: club as ClubInfo, players: [], matches: [], freePlaces, memberRole, teams };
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

  return {
    club: club as ClubInfo,
    players: ((players ?? []) as ClubPlayer[]).sort((a, b) =>
      (a.full_name ?? "").localeCompare(b.full_name ?? "")
    ),
    matches: (matches ?? []) as ClubMatch[],
    freePlaces,
    memberRole,
    teams,
  };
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
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth).getTime();
  if (Number.isNaN(birth)) return null;
  const age = Math.floor((now - birth) / (365.25 * 24 * 3600 * 1000));
  const group = getAgeGroup(age);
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
