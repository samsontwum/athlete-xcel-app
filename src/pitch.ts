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

/** Metres between two positions. */
export function metres(a: LatLon, b: LatLon) {
  const q = local(a, b);
  return Math.hypot(q.e, q.n);
}
