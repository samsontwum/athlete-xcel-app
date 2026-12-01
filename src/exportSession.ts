import type { TrackPoint, VestFile } from "./protocol";
import { frameOf, type Corners } from "./pitch";

/*
 * Turns a downloaded session into the same JSON shape as the raw file
 * the Action Tracer app exports, so the ATHLETE-XCEL platform can read it
 * unchanged.
 */

/*
 * The vest sends the date as DDMM (checked on a real vest: 3011 on
 * 30 November). The document says MMDD; the demo app was right. If the
 * DDMM reading is not a valid date, the other one is tried.
 */
export function decodeDate(raw: number, year = new Date().getFullYear()) {
  const a = Math.floor((raw % 10000) / 100);
  const b = raw % 100;
  const demo = { month: b, day: a };
  const doc = { month: a, day: b };
  const valid = (d: { month: number; day: number }) => d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= 31;
  const pick = valid(demo) ? demo : valid(doc) ? doc : null;
  return pick ? { year, ...pick } : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Start of the session as a Date (the vest counts in UTC). */
export function sessionStart(file: VestFile): Date | null {
  const date = decodeDate(file.startDateRaw);
  if (!date) return null;
  const start = new Date(Date.UTC(date.year, date.month - 1, date.day) + file.startMs);
  // A session recorded in late December and read in January belongs to last year.
  if (start.getTime() > Date.now() + 2 * 24 * 3600 * 1000) start.setUTCFullYear(start.getUTCFullYear() - 1);
  return start;
}

/** Local date and time, as the Action Tracer app writes it ("2026-11-30 14:28:33"). */
export function sessionDateTime(file: VestFile) {
  const start = sessionStart(file);
  if (!start) return "?";
  return `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())} ${pad(start.getHours())}:${pad(start.getMinutes())}:${pad(start.getSeconds())}`;
}

/** The pitch the session was played on, so the platform can draw heat map and replay. */
export type PitchChoice = { name: string; corners: Corners } | null;

export function toActionTracerJson(file: VestFile, points: TrackPoint[], vestName: string, owner: string, pitch: PitchChoice = null) {
  const startSecond = file.startMs / 1000;
  // Every position is kept (10 per second), as in the Action Tracer files: fewer
  // positions would cut corners and lower distance and top speed.
  const kept = points.map((point) => ({
    Latitude: Number(point.latitude.toFixed(7)),
    Longitude: Number(point.longitude.toFixed(7)),
    TimeCountFromDaySecond: Number((startSecond + point.ms / 1000).toFixed(1)),
  }));
  const last = points[points.length - 1];
  const frame = pitch ? frameOf(pitch.corners) : null;
  const corner = (p: { latitude: number; longitude: number }) => ({ Latitude: p.latitude, Longitude: p.longitude });
  const pitchPart = frame && pitch
    ? {
        RecordMap: {
          MapName: pitch.name,
          HeightM: Number(frame.lengthM.toFixed(2)),
          WidthM: Number(frame.widthM.toFixed(2)),
          TopLeft: corner(pitch.corners.topLeft),
          TopRight: corner(pitch.corners.topRight),
          BottomRight: corner(pitch.corners.bottomRight),
          BottomLeft: corner(pitch.corners.bottomLeft),
        },
      }
    : {};
  return {
    Summary: {
      StartDateFormat: sessionDateTime(file),
      StartSecondFromDay: startSecond,
      DurationSecond: last ? Math.round(last.ms / 1000) : 0,
      OwnerName: owner,
      Name: vestName,
      Source: "athlete-xcel-app",
      VestFileId: file.id,
      VestDateRaw: file.startDateRaw,
      ...pitchPart,
    },
    LocationPackages: kept,
    // Metres on the pitch for each position, in the same order (only with a pitch).
    ...(frame
      ? {
          FixSimpleCoordinates: kept.map((p) => {
            const q = frame.toPitch({ latitude: p.Latitude, longitude: p.Longitude });
            return { X: Number(q.X.toFixed(2)), Y: Number(q.Y.toFixed(2)) };
          }),
        }
      : {}),
  };
}
