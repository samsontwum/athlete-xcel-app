import { sortTeams } from "./shared/teams";
import { supabase } from "./supabase";

/*
 * Trainer mode: the club of a coach (owner or staff), its players, and
 * which vest each player wears. The link is the website's
 * vest_assignments table (club, vest name → player), so a vest linked in
 * the app is also known on the website, and the other way round. Only
 * the club's owner and staff can read or change it (database rules). A
 * trainer who runs one team gets the players and vests of that team only.
 */
export type TeamPlayer = { id: string; name: string };
export type Team = {
  clubId: string;
  clubName: string;
  players: TeamPlayer[];
  /** vest label → player id */
  vests: Record<string, string>;
  /** Vest labels that belong to other teams of the club: leave those alone. */
  otherVests: string[];
};

/** The key a vest is remembered by, as on the website (lib/vestAssignments): lower case, single spaces. */
function vestLabel(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120);
}

export async function loadTeam(userId: string): Promise<Team | null> {
  const { data: memberships, error } = await supabase
    .from("club_members")
    .select("*, clubs(name)")
    .eq("user_id", userId)
    .in("role", ["owner", "staff"])
    .limit(1);
  if (error) throw error;
  const first = (memberships ?? [])[0] as { club_id: string; role: string; team_ids?: string[] | null; clubs: { name: string } | { name: string }[] | null } | undefined;
  if (!first) return null;
  const teamIds = first.role === "staff" ? (first.team_ids ?? []) : [];
  const club = Array.isArray(first.clubs) ? (first.clubs[0]?.name ?? "") : (first.clubs?.name ?? "");

  const [{ data: members }, { data: vestRows }, { data: teamRows }, { data: others }] = await Promise.all([
    supabase.from("club_members").select("user_id").eq("club_id", first.club_id).eq("role", "player"),
    supabase.from("vest_assignments").select("label, player_id").eq("club_id", first.club_id),
    teamIds.length ? supabase.from("football_teams").select("name").in("id", teamIds) : Promise.resolve({ data: [] as { name: string }[] }),
    teamIds.length ? supabase.rpc("vests_of_other_teams", { club: first.club_id }) : Promise.resolve({ data: [] as string[] }),
  ]);
  const clubName = [club, sortTeams((teamRows ?? []) as { name: string }[]).map((row) => row.name).join(", ")].filter(Boolean).join(" · ");
  const ids = (members ?? []).map((row) => row.user_id as string);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const players = (profiles ?? [])
    .map((row) => ({ id: row.id as string, name: ((row.full_name as string | null) ?? "").trim() || "?" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const vests = Object.fromEntries((vestRows ?? []).map((row) => [row.label as string, row.player_id as string]));
  return { clubId: first.club_id, clubName, players, vests, otherVests: (others ?? []) as string[] };
}

/** This vest is worn by a player of another team of the club. */
export const isOtherTeamsVest = (team: Team, vestName: string) => team.otherVests.includes(vestLabel(vestName));

export async function linkVest(team: Team, vestName: string, playerId: string | null) {
  const label = vestLabel(vestName);
  if (!playerId) {
    const { error } = await supabase.from("vest_assignments").delete().eq("club_id", team.clubId).eq("label", label);
    if (error) throw error;
    return;
  }
  // One vest per player: a player linked to another vest is moved to this one.
  const other = Object.entries(team.vests).find(([key, id]) => id === playerId && key !== label);
  if (other) {
    const { error } = await supabase.from("vest_assignments").delete().eq("club_id", team.clubId).eq("label", other[0]);
    if (error) throw error;
  }
  const { error } = await supabase
    .from("vest_assignments")
    .upsert({ club_id: team.clubId, label, player_id: playerId, updated_at: new Date().toISOString() }, { onConflict: "club_id,label" });
  if (error) throw error;
}

export function withLink(team: Team, vestName: string, playerId: string | null): Team {
  const label = vestLabel(vestName);
  const vests = Object.fromEntries(Object.entries(team.vests).filter(([key, id]) => key !== label && id !== playerId));
  if (playerId) vests[label] = playerId;
  return { ...team, vests };
}

export const playerOfVest = (team: Team, vestName: string) => {
  const id = team.vests[vestLabel(vestName)];
  return team.players.find((player) => player.id === id) ?? null;
};
