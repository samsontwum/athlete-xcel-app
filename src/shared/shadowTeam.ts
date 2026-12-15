/* Copied from the website (lib/shadowTeam.ts); keep the two the same. */
/*
 * Shadow team: a scout (or club staff) builds his ideal eleven in a 4-3-3.
 * A player only sees in how many shadow teams he is, never whose.
 *
 * The database side is supabase/migrations/20261018_shadow_teams.sql:
 * create_shadow_team, rename_shadow_team, delete_shadow_team,
 * set_shadow_slot, my_shadow_teams, shadow_candidates (scout or club)
 * and my_shadow_team_count (player).
 */

export const SHADOW_SLOTS = ["gk", "rb", "rcb", "lcb", "lb", "dm", "rcm", "lcm", "rw", "st", "lw"] as const;
export type ShadowSlot = (typeof SHADOW_SLOTS)[number];

/** At most this many shadow teams per person during the pilot. */
export const MAX_SHADOW_TEAMS = 3;

/*
 * Where each position sits on a pitch drawn left to right (own goal on
 * the left). x and y are percentages of the pitch length and width;
 * y = 0 is the left touchline when attacking to the right.
 */
export const SLOT_LAYOUT: Record<ShadowSlot, { x: number; y: number; short: string; label: string }> = {
  gk: { x: 6, y: 50, short: "GK", label: "Goalkeeper" },
  rb: { x: 25, y: 85, short: "RB", label: "Right back" },
  rcb: { x: 20, y: 63, short: "CB", label: "Centre back" },
  lcb: { x: 20, y: 37, short: "CB", label: "Centre back" },
  lb: { x: 25, y: 15, short: "LB", label: "Left back" },
  dm: { x: 39, y: 50, short: "DM", label: "Defensive midfielder" },
  rcm: { x: 54, y: 70, short: "CM", label: "Central midfielder" },
  lcm: { x: 54, y: 30, short: "CM", label: "Central midfielder" },
  rw: { x: 75, y: 85, short: "RW", label: "Right winger" },
  st: { x: 84, y: 50, short: "ST", label: "Striker" },
  lw: { x: 75, y: 15, short: "LW", label: "Left winger" },
};

export type ShadowPlayer = {
  id: string;
  name: string;
  position: string | null;
  club: string | null;
  nationality: string | null;
  age: number | null;
  /** In the club's own squad (club staff); false for scouts. */
  inSquad: boolean;
  /** Best in sessions that count, last 120 days; null without data. */
  top_speed_kmh: number | null;
  distance_km: number | null;
};

export type ShadowTeam = {
  id: string;
  name: string;
  formation: string;
  updated_at: string;
  slots: Partial<Record<ShadowSlot, ShadowPlayer>>;
};

function isShadowSlot(value: unknown): value is ShadowSlot {
  return typeof value === "string" && (SHADOW_SLOTS as readonly string[]).includes(value);
}

const num = (value: unknown) => {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
};
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

function parseShadowPlayer(raw: unknown): ShadowPlayer | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = text(row.id);
  if (!id) return null;
  return {
    id,
    name: text(row.name) ?? "Player",
    position: text(row.position),
    club: text(row.club),
    nationality: text(row.nationality),
    age: num(row.age),
    inSquad: row.in_squad === true,
    top_speed_kmh: num(row.top_speed_kmh),
    distance_km: num(row.distance_km),
  };
}

export function parseShadowPlayers(raw: unknown): ShadowPlayer[] {
  return Array.isArray(raw) ? raw.map(parseShadowPlayer).filter((player): player is ShadowPlayer => Boolean(player)) : [];
}

export function parseShadowTeams(raw: unknown): ShadowTeam[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const id = text(row.id);
    if (!id) return [];
    const slots: Partial<Record<ShadowSlot, ShadowPlayer>> = {};
    if (Array.isArray(row.slots)) {
      for (const entry of row.slots) {
        if (!entry || typeof entry !== "object") continue;
        const slot = (entry as Record<string, unknown>).slot;
        const player = parseShadowPlayer((entry as Record<string, unknown>).player);
        if (isShadowSlot(slot) && player) slots[slot] = player;
      }
    }
    return [{
      id,
      name: text(row.name) ?? "Shadow team",
      formation: text(row.formation) ?? "4-3-3",
      updated_at: text(row.updated_at) ?? "",
      slots,
    }];
  });
}

/** Initials for a player chip: "Kwame Mensah" -> "KM". */
export function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** Team profile: averages over outfield players with data. */
export function shadowTeamProfile(team: ShadowTeam) {
  const players = SHADOW_SLOTS.map((slot) => team.slots[slot]).filter((player): player is ShadowPlayer => Boolean(player));
  const outfield = SHADOW_SLOTS.filter((slot) => slot !== "gk")
    .map((slot) => team.slots[slot])
    .filter((player): player is ShadowPlayer => Boolean(player));
  const average = (values: (number | null)[]) => {
    const known = values.filter((value): value is number => value !== null);
    return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
  };
  const ages = average(players.map((player) => player.age));
  const countries = new Map<string, number>();
  for (const player of players) {
    if (player.nationality) countries.set(player.nationality, (countries.get(player.nationality) ?? 0) + 1);
  }
  return {
    filled: players.length,
    topSpeed: average(outfield.map((player) => player.top_speed_kmh)),
    distance: average(outfield.map((player) => player.distance_km)),
    age: ages,
    /** Players with at least one trusted GPS session in the last 120 days. */
    withData: players.filter((player) => player.top_speed_kmh !== null || player.distance_km !== null).length,
    /** Nationalities, most players first. */
    nationalities: [...countries.entries()].sort((a, b) => b[1] - a[1]),
  };
}
