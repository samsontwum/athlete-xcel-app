/* Copied from the website (lib/footballClubs.ts); keep the two the same. */
/*
 * The list of real football clubs (Belgium), known by stamnummer, and
 * their teams. Read through search_football_clubs and football_teams_of.
 */

export type FootballClub = {
  id: string;
  stamnummer: number | null;
  name: string;
  municipality: string | null;
  locality: string | null;
  status: "listed" | "pending" | "hidden";
  /** A club account on ATHLETE-XCEL is linked to it. */
  onPlatform: boolean;
};

export type FootballTeam = { id: string; name: string; status: "listed" | "pending" | "hidden" };

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
const status = (value: unknown): FootballClub["status"] => (value === "pending" || value === "hidden" ? value : "listed");

export function parseClubs(data: unknown): FootballClub[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const id = text(item.id);
    const name = text(item.name);
    if (!id || !name) return [];
    return [
      {
        id,
        name,
        stamnummer: typeof item.stamnummer === "number" ? item.stamnummer : null,
        municipality: text(item.municipality),
        locality: text(item.locality),
        status: status(item.status),
        onPlatform: item.on_platform === true,
      },
    ];
  });
}

export function parseTeams(data: unknown): FootballTeam[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const id = text(item.id);
    const name = text(item.name);
    return id && name ? [{ id, name, status: status(item.status) }] : [];
  });
}

/** "Maldegem - Kleit" or "Sint-Laureins" */
export function clubPlace(club: Pick<FootballClub, "municipality" | "locality">) {
  return [club.municipality, club.locality].filter(Boolean).join(" - ");
}

/** Common team names, offered first when a club adds its teams. */
export const TEAM_SUGGESTIONS = ["First team", "Reserves", "U21", "U19", "U17", "U16", "Women", "Veterans"];

/** Teams on the platform start at U16 (same rule as add_football_team). */
export function isBelowU16(teamName: string) {
  const age = /\bu\s?-?(\d{1,2})\b/i.exec(teamName);
  if (age && Number(age[1]) < 16) return true;
  return /(duiveltjes|miniemen|kadetten|diablotins|minimes|cadets|d[eé]butants)/i.test(teamName);
}
