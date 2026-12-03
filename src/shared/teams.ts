/* Copied from the website (lib/teams.ts); keep the two the same. */
/*
 * The teams of a club (U12, U15, U17, U21, first team, ...), from the
 * club's entry in the club list. A player belongs to one team.
 */

export type ClubTeam = { id: string; name: string };

/** Youngest first: U12 before U15 before U21, then the senior teams. */
export function teamRank(name: string) {
  const youth = /^U\s?(\d{1,2})$/i.exec(name.trim());
  if (youth) return Number(youth[1]);
  if (/first|eerste|premi/i.test(name)) return 50;
  if (/reserve/i.test(name)) return 51;
  return 60;
}

export function sortTeams<T extends { name: string }>(teams: T[]) {
  return [...teams].sort((a, b) => teamRank(a.name) - teamRank(b.name) || a.name.localeCompare(b.name));
}

/** The team chosen in the address (?team=<id>), so a link can open one team. */
export function teamFromAddress() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("team") ?? "";
}
