/* Copied from the website (lib/formations.ts); keep the two the same. */
/*
 * Systems a player can name as his favourite, with every place in it.
 * Drawn on a pitch from the own goal (bottom, y = 100) to the opponent's
 * goal (top, y = 0); x = 0 is the left touchline. `label` is the position
 * name, so a place also tells the scores which position group he plays.
 */

export type FormationName = "4-3-3" | "4-4-2" | "4-2-3-1" | "3-5-2";

export type Spot = { key: string; x: number; y: number; label: string; short: string };

const GK: Spot = { key: "gk", x: 50, y: 92, label: "Goalkeeper", short: "GK" };

export const FORMATIONS: Record<FormationName, Spot[]> = {
  "4-3-3": [
    GK,
    { key: "lb", x: 15, y: 72, label: "Left back", short: "LB" },
    { key: "lcb", x: 38, y: 76, label: "Centre back", short: "CB" },
    { key: "rcb", x: 62, y: 76, label: "Centre back", short: "CB" },
    { key: "rb", x: 85, y: 72, label: "Right back", short: "RB" },
    { key: "dm", x: 50, y: 58, label: "Defensive midfielder", short: "DM" },
    { key: "lcm", x: 32, y: 46, label: "Central midfielder", short: "CM" },
    { key: "rcm", x: 68, y: 46, label: "Central midfielder", short: "CM" },
    { key: "lw", x: 15, y: 24, label: "Left winger", short: "LW" },
    { key: "st", x: 50, y: 16, label: "Striker", short: "ST" },
    { key: "rw", x: 85, y: 24, label: "Right winger", short: "RW" },
  ],
  "4-4-2": [
    GK,
    { key: "lb", x: 15, y: 72, label: "Left back", short: "LB" },
    { key: "lcb", x: 38, y: 76, label: "Centre back", short: "CB" },
    { key: "rcb", x: 62, y: 76, label: "Centre back", short: "CB" },
    { key: "rb", x: 85, y: 72, label: "Right back", short: "RB" },
    { key: "lm", x: 15, y: 46, label: "Left winger", short: "LM" },
    { key: "lcm", x: 38, y: 50, label: "Central midfielder", short: "CM" },
    { key: "rcm", x: 62, y: 50, label: "Central midfielder", short: "CM" },
    { key: "rm", x: 85, y: 46, label: "Right winger", short: "RM" },
    { key: "lst", x: 38, y: 18, label: "Striker", short: "ST" },
    { key: "rst", x: 62, y: 18, label: "Striker", short: "ST" },
  ],
  "4-2-3-1": [
    GK,
    { key: "lb", x: 15, y: 72, label: "Left back", short: "LB" },
    { key: "lcb", x: 38, y: 76, label: "Centre back", short: "CB" },
    { key: "rcb", x: 62, y: 76, label: "Centre back", short: "CB" },
    { key: "rb", x: 85, y: 72, label: "Right back", short: "RB" },
    { key: "ldm", x: 38, y: 56, label: "Defensive midfielder", short: "DM" },
    { key: "rdm", x: 62, y: 56, label: "Defensive midfielder", short: "DM" },
    { key: "lw", x: 15, y: 32, label: "Left winger", short: "LW" },
    { key: "am", x: 50, y: 34, label: "Attacking midfielder", short: "AM" },
    { key: "rw", x: 85, y: 32, label: "Right winger", short: "RW" },
    { key: "st", x: 50, y: 14, label: "Striker", short: "ST" },
  ],
  "3-5-2": [
    GK,
    { key: "lcb", x: 28, y: 76, label: "Centre back", short: "CB" },
    { key: "cb", x: 50, y: 78, label: "Centre back", short: "CB" },
    { key: "rcb", x: 72, y: 76, label: "Centre back", short: "CB" },
    { key: "lwb", x: 10, y: 50, label: "Left back", short: "LWB" },
    { key: "ldm", x: 35, y: 56, label: "Defensive midfielder", short: "DM" },
    { key: "am", x: 50, y: 40, label: "Attacking midfielder", short: "AM" },
    { key: "rdm", x: 65, y: 56, label: "Defensive midfielder", short: "DM" },
    { key: "rwb", x: 90, y: 50, label: "Right back", short: "RWB" },
    { key: "lst", x: 38, y: 18, label: "Striker", short: "ST" },
    { key: "rst", x: 62, y: 18, label: "Striker", short: "ST" },
  ],
};

export const FORMATION_NAMES = Object.keys(FORMATIONS) as FormationName[];

export function isFormation(value: unknown): value is FormationName {
  return typeof value === "string" && value in FORMATIONS;
}

export function spotOf(system: string | null | undefined, key: string | null | undefined) {
  if (!isFormation(system) || !key) return null;
  return FORMATIONS[system].find((spot) => spot.key === key) ?? null;
}
