/*
 * Pitch geometry (no phone storage, so it can be tested on its own).
 *
 * Positions on the pitch follow the Action Tracer files, so the platform
 * reads them unchanged: the centre of the pitch is 0,0; Y runs along the
 * pitch from the top end (TopLeft–TopRight) to the bottom end; X runs
 * across, towards the right-hand side (TopRight–BottomRight).
 */
export type LatLon = { latitude: number; longitude: number };
export type Corners = { topLeft: LatLon; topRight: LatLon; bottomRight: LatLon; bottomLeft: LatLon };

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/* Limits the platform accepts for a pitch (lib/actionTracer.ts). */
export const LENGTH_RANGE: [number, number] = [40, 130];
export const WIDTH_RANGE: [number, number] = [25, 100];

function centreOf(c: Corners): LatLon {
  const all = [c.topLeft, c.topRight, c.bottomRight, c.bottomLeft];
  return {
    latitude: all.reduce((s, p) => s + p.latitude, 0) / 4,
    longitude: all.reduce((s, p) => s + p.longitude, 0) / 4,
  };
}

/** Metres east and north of `origin`. */
function local(origin: LatLon, p: LatLon) {
  return {
    e: rad(p.longitude - origin.longitude) * R * Math.cos(rad(origin.latitude)),
    n: rad(p.latitude - origin.latitude) * R,
  };
}

const mid = (a: { e: number; n: number }, b: { e: number; n: number }) => ({ e: (a.e + b.e) / 2, n: (a.n + b.n) / 2 });

/** The frame of a field: size, and a function from GPS to metres on the pitch. */
export function frameOf(corners: Corners) {
  const origin = centreOf(corners);
  const tl = local(origin, corners.topLeft);
  const tr = local(origin, corners.topRight);
  const br = local(origin, corners.bottomRight);
  const bl = local(origin, corners.bottomLeft);
  const top = mid(tl, tr);
  const bottom = mid(bl, br);
  const left = mid(tl, bl);
  const right = mid(tr, br);
  const lengthM = Math.hypot(bottom.e - top.e, bottom.n - top.n);
  const widthM = Math.hypot(right.e - left.e, right.n - left.n);
  // Y: from the top end to the bottom end. X: a quarter turn from Y, towards the right-hand side.
  const v = { e: (bottom.e - top.e) / (lengthM || 1), n: (bottom.n - top.n) / (lengthM || 1) };
  const u = { e: -v.n, n: v.e };
  return {
    lengthM,
    widthM,
    centre: origin,
    toPitch(p: LatLon) {
      const q = local(origin, p);
      return { X: q.e * u.e + q.n * u.n, Y: q.e * v.e + q.n * v.n };
    },
  };
}

export function sizeProblem(lengthM: number, widthM: number): "length" | "width" | null {
  if (lengthM < LENGTH_RANGE[0] || lengthM > LENGTH_RANGE[1]) return "length";
  if (widthM < WIDTH_RANGE[0] || widthM > WIDTH_RANGE[1]) return "width";
  return null;
}

/* A corner further than this from a neat rectangle was put in the wrong place. */
const SKEW_LIMIT_M = 6;

/**
 * Corners that cannot be right: "turned" when the goal lines are longer than
 * the sidelines (the whole heat map would be a quarter turn off), "skewed"
 * when the four corners do not make a rectangle.
 */
export function shapeProblem(corners: Corners): "turned" | "skewed" | null {
  const frame = frameOf(corners);
  if (frame.widthM > frame.lengthM * 1.05) return "turned";
  const off = Object.values(corners).map((corner) => {
    const { X, Y } = frame.toPitch(corner);
    return Math.hypot(Math.abs(X) - frame.widthM / 2, Math.abs(Y) - frame.lengthM / 2);
  });
  return Math.max(...off) > SKEW_LIMIT_M ? "skewed" : null;
}

/** The middle one of the measured positions: one bad position does not move the corner, as it does with an average. */
export function middlePosition(points: LatLon[]): LatLon {
  const middle = (key: keyof LatLon) => {
    const sorted = points.map((point) => point[key]).sort((a, b) => a - b);
    const half = sorted.length >> 1;
    return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
  };
  return { latitude: middle("latitude"), longitude: middle("longitude") };
}

/* Metres beside the lines that still count as on the pitch. */
const LINE_MARGIN_M = 3;
/* With less of the session on a pitch than this, it was not played there. */
const MIN_SHARE = 0.25;

/**
 * Which pitch a session was played on: the one with the largest share of the
 * positions between its lines. The distance to the centre alone picks the
 * wrong one at a sports park with pitches side by side. Pitches that fit
 * equally well (a small one inside a big one): the nearest centre. -1 when
 * none fits.
 */
export function bestPitch(pitches: Corners[], points: LatLon[]): number {
  if (!points.length) return -1;
  const step = Math.max(1, Math.floor(points.length / 1000));
  const some = points.filter((_, index) => index % step === 0);
  const middle = middlePosition(some);
  let best = { index: -1, share: 0, distance: Infinity };
  pitches.forEach((corners, index) => {
    const frame = frameOf(corners);
    const distance = metres(frame.centre, middle);
    if (distance > 250) return;
    const inside = some.filter((point) => {
      const { X, Y } = frame.toPitch(point);
      return Math.abs(X) <= frame.widthM / 2 + LINE_MARGIN_M && Math.abs(Y) <= frame.lengthM / 2 + LINE_MARGIN_M;
    }).length;
    const share = inside / some.length;
    if (share < MIN_SHARE) return;
    const equal = Math.abs(share - best.share) <= 0.03;
    if (equal ? distance < best.distance : share > best.share) best = { index, share, distance };
  });
  return best.index;
}

/** Metres between two positions. */
export function metres(a: LatLon, b: LatLon) {
  const q = local(a, b);
  return Math.hypot(q.e, q.n);
}
