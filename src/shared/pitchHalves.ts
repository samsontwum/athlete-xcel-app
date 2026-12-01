import type { HeatmapView } from "./trackViews";

/* Copied from the website (lib/pitchHalves.ts), the part the app needs. */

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
