import type { TrackPoint } from "./protocol";

/*
 * Did a whole recording arrive? (No Bluetooth here, so it can be tested on
 * its own.) A download that stops halfway must never be uploaded: the
 * platform would show a match that is too short.
 */

/** What one download attempt gave; `ended` when the vest itself said it was finished. */
export type Attempt = { points: TrackPoint[]; ended: boolean };

/** The last position may come this much before the end the vest noted. */
const END_MARGIN_MS = 10_000;

/** The length the vest noted, in milliseconds; a recording can pass midnight. */
export function recordedMs(file: { startMs: number; endMs: number }) {
  const ms = file.endMs - file.startMs;
  return ms >= 0 ? ms : ms + 24 * 3600 * 1000;
}

export function isComplete(attempt: Attempt, durationMs: number) {
  if (attempt.ended) return true;
  const last = attempt.points[attempt.points.length - 1];
  return !!last && durationMs > 0 && last.ms >= durationMs - END_MARGIN_MS;
}

/** Two attempts that stop at the same place: the vest has no more (for example no GPS at the end). */
export function sameEnd(a: Attempt, b: Attempt) {
  const most = Math.max(a.points.length, b.points.length);
  return most > 0 && Math.abs(a.points.length - b.points.length) <= most * 0.01;
}
