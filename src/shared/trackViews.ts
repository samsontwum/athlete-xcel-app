/* Copied from the website (lib/trackViews.ts); keep the two the same. */
/*
 * Reading the heat map and intensity rows (session_track_views) that the
 * upload server saves for raw vest files. See lib/vestSession.ts
 * for how they are made.
 */

export type HeatmapView = {
  columns: number;
  rows: number;
  lengthM: number;
  widthM: number;
  sampleSeconds: number;
  cells: number[];
};

export type IntensityView = { blockSeconds: number; metres: number[] };

const isNumberList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item) && item >= 0);

export function parseHeatmap(raw: unknown): HeatmapView | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const columns = Number(row.columns);
  const rows = Number(row.rows);
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 2 || rows < 2 || columns > 60 || rows > 60) return null;
  if (!isNumberList(row.cells) || row.cells.length !== columns * rows) return null;
  return {
    columns,
    rows,
    lengthM: Number(row.length_m) || 105,
    widthM: Number(row.width_m) || 68,
    sampleSeconds: Number(row.sample_s) || 0.5,
    cells: row.cells,
  };
}

export function parseIntensity(raw: unknown): IntensityView | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const blockSeconds = Number(row.block_s);
  if (!(blockSeconds > 0) || !isNumberList(row.metres) || row.metres.length === 0) return null;
  return { blockSeconds, metres: row.metres };
}

/** Five steps light to dark; index 0 is the lightest. */
export const HEAT_STEPS = ["#e6f3ea", "#b5dcc2", "#6dbb8e", "#26915a", "#0a5c34"] as const;

/** Step for a cell: square root so quieter areas still show. */
export function heatStep(value: number, max: number) {
  if (value <= 0 || max <= 0) return -1;
  return Math.min(HEAT_STEPS.length - 1, Math.floor(Math.sqrt(value / max) * HEAT_STEPS.length));
}

/**
 * Change between the start and the end of the session: average metres per
 * block in the first third of the blocks against the last third.
 * Quiet blocks (under 40 m a minute: the half-time break, the bench) are
 * left out. Null when there are too few full blocks.
 */
export function intensityTrend(view: IntensityView) {
  // The last block is usually shorter.
  const full = view.metres.slice(0, -1).filter((metres) => metres >= (40 * view.blockSeconds) / 60);
  if (full.length < 4) return null;
  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const first = average(full.slice(0, Math.max(1, Math.floor(full.length / 3))));
  const last = average(full.slice(-Math.max(1, Math.floor(full.length / 3))));
  if (first <= 0) return null;
  return Math.round((last / first - 1) * 100);
}

export type SprintsView = {
  minKmh: number;
  sprints: { x0: number; y0: number; x1: number; y1: number; topKmh: number; metres: number; atSeconds: number }[];
};

export function parseSprints(raw: unknown): SprintsView | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!Array.isArray(row.sprints)) return null;
  const sprints = row.sprints.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const s = item as Record<string, unknown>;
    const values = [s.x0, s.y0, s.x1, s.y1, s.top_kmh, s.metres, s.at_s].map(Number);
    if (!values.every(Number.isFinite)) return [];
    const [x0, y0, x1, y1, topKmh, metres, atSeconds] = values;
    return [{ x0, y0, x1, y1, topKmh, metres, atSeconds }];
  });
  return { minKmh: Number(row.min_kmh) || 19.8, sprints };
}

export type ZonesView = { fromKmh: number[]; seconds: number[]; metres: number[] };

export function parseZones(raw: unknown): ZonesView | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!isNumberList(row.from_kmh) || !isNumberList(row.seconds) || !isNumberList(row.metres)) return null;
  if (row.seconds.length !== row.from_kmh.length || row.metres.length !== row.from_kmh.length || row.seconds.length < 2) return null;
  return { fromKmh: row.from_kmh, seconds: row.seconds, metres: row.metres };
}

/** Speed zones, slow (light) to fast (dark); one hue so the order reads at a glance. */
export const ZONE_COLORS = ["#86b6ef", "#5598e7", "#2a78d6", "#1c5cab", "#104281"] as const;

/*
 * Replay: the route on the pitch drawing, one point every few seconds
 * (session_track_views.track, see trackFrom in lib/vestSession.ts).
 * Positions in metres on the drawing; NaN where there is no position.
 */
export type TrackView = {
  stepSeconds: number;
  lengthM: number;
  widthM: number;
  along: Float32Array;
  across: Float32Array;
  kmh: Float32Array;
  pause: [number, number] | null;
  off: [number, number][];
};

const TRACK_NONE = -32768;

const isPeriod = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === "number" && Number.isFinite(item)) && value[1] > value[0];

export function parseTrack(raw: unknown): TrackView | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const stepSeconds = Number(row.step_s);
  const lengthM = Number(row.length_m);
  const widthM = Number(row.width_m);
  const points = Number(row.points);
  if (!(stepSeconds > 0) || !(lengthM > 0) || !(widthM > 0) || !(points > 1) || typeof row.data !== "string") return null;
  let bytes: Uint8Array;
  try {
    const text = atob(row.data);
    bytes = new Uint8Array(text.length);
    for (let index = 0; index < text.length; index++) bytes[index] = text.charCodeAt(index);
  } catch {
    return null;
  }
  if (bytes.length !== points * 6) return null;
  const view = new DataView(bytes.buffer);
  const along = new Float32Array(points);
  const across = new Float32Array(points);
  const kmh = new Float32Array(points);
  for (let index = 0; index < points; index++) {
    const x = view.getInt16(index * 6, true);
    const y = view.getInt16(index * 6 + 2, true);
    const speed = view.getInt16(index * 6 + 4, true);
    along[index] = x === TRACK_NONE ? Number.NaN : x / 10;
    across[index] = y === TRACK_NONE ? Number.NaN : y / 10;
    kmh[index] = speed === TRACK_NONE ? Number.NaN : speed / 10;
  }
  return {
    stepSeconds,
    lengthM,
    widthM,
    along,
    across,
    kmh,
    pause: isPeriod(row.pause) ? row.pause : null,
    off: Array.isArray(row.off) ? row.off.filter(isPeriod) : [],
  };
}
