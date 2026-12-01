/* Copied from the website (lib/positions.ts); keep the two the same. */
/*
 * One rule for turning what a player typed as his position into one of
 * the six groups the scores use. Players type it themselves, in English,
 * Dutch or French ("Middenvelder", "Aanvallende middenvelder", "Ailier
 * gauche"), so exact matches alone are not enough: known names first,
 * then key words.
 */

export type PositionGroup =
  | "Goalkeeper"
  | "Centre Back"
  | "Full Back"
  | "Midfielder"
  | "Winger"
  | "Forward"
  | "Unknown";

const clean = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/* Checked in this order: the first group with a matching word wins. */
const RULES: [Exclude<PositionGroup, "Unknown">, RegExp][] = [
  ["Goalkeeper", /\b(goal ?keeper|keeper|goalie|doelman|doelvrouw|gardien|portier|gk)\b/],
  ["Full Back", /\b(full ?back|wing ?back|left back|right back|lb|rb|lwb|rwb|back (gauche|droit)|lateral|arriere (gauche|droit)|(linker|rechter|linkse|rechtse) ?(full ?back|verdediger|back)|flankverdediger|(links|rechts)(achter|back))\b/],
  ["Centre Back", /\b(cent(re|er|ral)? ?back|central defender|cent(re|er) defender|cb|centrale verdediger|central|libero|stopper|defenseur central|defenseur|verdediger|defender)\b/],
  ["Winger", /\b(winger|wing|left wing|right wing|lw|rw|flank(speler|aanvaller)?|buitenspeler|(links|rechts)buiten|ailier|(linker|rechter) ?(flank|winger))\b/],
  ["Forward", /\b(forward|striker|cent(re|er) forward|cf|st|spits|diepe spits|aanvaller|attaquant|avant ?centre|buteur|neuf)\b/],
  ["Midfielder", /\b(midfield(er)?|cm|cdm|cam|dm|am|middenvelder|middenveld|controleur|milieu( de terrain)?|(defensieve|aanvallende|centrale) middenvelder|box to box|playmaker|sentinelle|meneur)\b/],
];

export function positionGroup(position: string | null | undefined): PositionGroup {
  if (!position) return "Unknown";
  const value = clean(position);
  if (!value) return "Unknown";
  // "Aanvallende middenvelder", "milieu offensif": a midfielder, not a forward.
  if (/\b(middenvelder|midfielder|milieu)\b/.test(value)) return "Midfielder";
  for (const [group, pattern] of RULES) {
    if (pattern.test(value)) return group;
  }
  return "Unknown";
}

/** The group, or null when it is not known (for filters that skip unknown positions). */
export function positionGroupOrNull(position: string | null | undefined): Exclude<PositionGroup, "Unknown"> | null {
  const group = positionGroup(position);
  return group === "Unknown" ? null : group;
}
