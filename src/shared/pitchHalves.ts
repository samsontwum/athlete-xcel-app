/* Copied from the website (lib/pitchHalves.ts); keep the two the same. */
import type { HeatmapView } from "./trackViews";
import { positionGroup } from "./positions";

/*
 * The heat map of each half of a match (session_track_views.halves, see
 * lib/actionTracer.ts) and the direction of play.
 *
 * `direction` is the way the team attacked in the FIRST half on the pitch
 * as drawn for the session: "right" = towards the right end. After the
 * break the team plays the other way, so the second half is turned
 * around (a half-turn: both ends and both flanks swap). The result always
 * shows the team attacking to the right; facing right, the player's left
 * flank is the top of the drawing.
 */

export type AttackDirection = "left" | "right";

export type HalfView = {
  seconds: number;
  cells: number[];
  along: [number, number, number];
  across: [number, number, number];
  boxes: [number, number];
};

export type HalvesView = {
  columns: number;
  rows: number;
  lengthM: number;
  widthM: number;
  breakFromSeconds: number;
  breakToSeconds: number;
  /** Compass direction of the marked pitch (top to bottom end), or null. */
  axisDeg: number | null;
  /** The marked pitch is a normal top view, so the flanks (left, right) can be named. */
  proper: boolean;
  halves: [HalfView, HalfView];
};

const numbers = (value: unknown, length?: number): number[] | null =>
  Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item) && item >= 0) && (length === undefined || value.length === length)
    ? (value as number[])
    : null;

function parseHalf(raw: unknown, cellCount: number): HalfView | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const cells = numbers(row.cells, cellCount);
  const along = numbers(row.along, 3);
  const across = numbers(row.across, 3);
  const boxes = numbers(row.boxes, 2);
  const seconds = Number(row.seconds);
  if (!cells || !along || !across || !boxes || !(seconds > 0)) return null;
  return { seconds, cells, along: along as HalfView["along"], across: across as HalfView["across"], boxes: boxes as HalfView["boxes"] };
}

export function parseHalves(raw: unknown): HalvesView | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const columns = Number(row.columns);
  const rows = Number(row.rows);
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 2 || rows < 2 || columns > 60 || rows > 60) return null;
  if (!Array.isArray(row.halves) || row.halves.length !== 2) return null;
  const first = parseHalf(row.halves[0], columns * rows);
  const second = parseHalf(row.halves[1], columns * rows);
  if (!first || !second) return null;
  const axis = Number(row.axis_deg);
  return {
    columns,
    rows,
    lengthM: Number(row.length_m) || 105,
    widthM: Number(row.width_m) || 68,
    breakFromSeconds: Number(row.break_from_s) || 0,
    breakToSeconds: Number(row.break_to_s) || 0,
    axisDeg: row.axis_deg === null || row.axis_deg === undefined || !Number.isFinite(axis) ? null : axis,
    proper: row.proper === true,
    halves: [first, second],
  };
}

export const isDirection = (value: unknown): value is AttackDirection => value === "left" || value === "right";

/* A half-turn of the drawing: the cell order reversed. */
const turned = (cells: number[]) => [...cells].reverse();

/** Does this half need turning around so the team attacks to the right? */
export function turnHalf(index: 0 | 1, direction: AttackDirection) {
  const firstToRight = direction === "right";
  return index === 0 ? !firstToRight : firstToRight;
}

/** The whole match as one heat map with the team attacking to the right. */
export function alignedHeatmap(view: HalvesView, direction: AttackDirection): HeatmapView {
  const parts = view.halves.map((half, index) => (turnHalf(index as 0 | 1, direction) ? turned(half.cells) : half.cells));
  return {
    columns: view.columns,
    rows: view.rows,
    lengthM: view.lengthM,
    widthM: view.widthM,
    // Seconds per cell: one "sample" of a second.
    sampleSeconds: 1,
    cells: parts[0].map((value, index) => value + parts[1][index]),
  };
}

/** One half as drawn (to choose the direction on). */
export function halfHeatmap(view: HalvesView, index: 0 | 1): HeatmapView {
  return { columns: view.columns, rows: view.rows, lengthM: view.lengthM, widthM: view.widthM, sampleSeconds: 1, cells: view.halves[index].cells };
}

/** Both halves added together as they were played, not turned: the whole match as on the pitch. */
export function wholeHeatmap(view: HalvesView): HeatmapView {
  const [first, second] = view.halves;
  const cells = first.cells.map((value, index) => value + (second.cells[index] ?? 0));
  return { columns: view.columns, rows: view.rows, lengthM: view.lengthM, widthM: view.widthM, sampleSeconds: 1, cells };
}

export type ZoneShares = {
  minutes: [number, number];
  ownThird: number;
  middleThird: number;
  attackingThird: number;
  ownBox: number;
  opponentBox: number;
  left: number;
  centre: number;
  right: number;
};

/** Share of the time on the pitch (both halves) per zone, in percent, with the team attacking to the right. */
export function zoneShares(view: HalvesView, direction: AttackDirection): ZoneShares {
  let own = 0;
  let middle = 0;
  let attacking = 0;
  let ownBox = 0;
  let opponentBox = 0;
  let left = 0;
  let centre = 0;
  let right = 0;
  view.halves.forEach((half, index) => {
    const toRight = !turnHalf(index as 0 | 1, direction);
    // Attacking to the right: the left end is his own goal and the top is his left flank.
    own += toRight ? half.along[0] : half.along[2];
    middle += half.along[1];
    attacking += toRight ? half.along[2] : half.along[0];
    ownBox += toRight ? half.boxes[0] : half.boxes[1];
    opponentBox += toRight ? half.boxes[1] : half.boxes[0];
    left += toRight ? half.across[0] : half.across[2];
    centre += half.across[1];
    right += toRight ? half.across[2] : half.across[0];
  });
  const total = own + middle + attacking || 1;
  const width = left + centre + right || 1;
  const pct = (value: number, of: number) => Math.round((value / of) * 100);
  return {
    minutes: [Math.round(view.halves[0].seconds / 60), Math.round(view.halves[1].seconds / 60)],
    ownThird: pct(own, total),
    middleThird: pct(middle, total),
    attackingThird: pct(attacking, total),
    ownBox: pct(ownBox, total),
    opponentBox: pct(opponentBox, total),
    left: pct(left, width),
    centre: pct(centre, width),
    right: pct(right, width),
  };
}

/** Where the player was along the drawn pitch in a half: 0 = left end, 1 = right end. */
function centreOfPlay(view: HalvesView, index: 0 | 1) {
  const half = view.halves[index];
  let total = 0;
  let sum = 0;
  half.cells.forEach((value, cell) => {
    total += value;
    sum += value * ((cell % view.columns) + 0.5);
  });
  return total > 0 ? sum / total / view.columns : 0.5;
}

/*
 * A proposal for the direction, never used without a person confirming
 * it. Only for positions that clearly lean to one end: a goalkeeper or
 * defender plays nearer his own goal, a winger or forward nearer the
 * other one. And only when the two halves sit on opposite ends, as they
 * should after changing ends.
 */
export function suggestDirection(view: HalvesView, position: string | null | undefined): AttackDirection | null {
  const group = positionGroup(position);
  const defensive = group === "Goalkeeper" || group === "Centre Back" || group === "Full Back";
  const attacking = group === "Forward" || group === "Winger";
  if (!defensive && !attacking) return null;
  const first = centreOfPlay(view, 0) - 0.5;
  const second = centreOfPlay(view, 1) - 0.5;
  if (first * second >= 0 || Math.abs(first) < 0.06 || Math.abs(second) < 0.06) return null;
  // First half on the left side: a defender defends the left goal, so his team attacks to the right.
  if (defensive) return first < 0 ? "right" : "left";
  return first > 0 ? "right" : "left";
}

/*
 * The same direction for another session of the same match. Players'
 * apps can mark the pitch the other way round; the angle of the marked
 * pitch tells. Null when it can't be known for sure.
 */
export function directionFor(reference: { direction: AttackDirection; axisDeg: number | null }, axisDeg: number | null): AttackDirection | null {
  if (reference.axisDeg === null || axisDeg === null) return null;
  const difference = Math.abs((((axisDeg - reference.axisDeg) % 360) + 540) % 360 - 180);
  // Within 30 degrees: the same way round. Near 180: the other way round. In between: a different pitch.
  if (difference <= 30) return reference.direction;
  if (difference >= 150) return reference.direction === "right" ? "left" : "right";
  return null;
}
