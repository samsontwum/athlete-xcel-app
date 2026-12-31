// Checks the pitch choice and the "did everything arrive" rule on made-up data.
// Usage: npm run test:calc
import assert from "node:assert/strict";
import { bestPitch, frameOf, middlePosition, shapeProblem, type Corners, type LatLon } from "./pitch.ts";
import { isComplete, recordedMs, sameEnd } from "./download.ts";

const LAT = 51;
const at = (east: number, north: number): LatLon => ({
  latitude: LAT + north / 111194.93,
  longitude: 3.4 + east / (111194.93 * Math.cos((LAT * Math.PI) / 180)),
});
/** A pitch along north and south, with its centre `east` metres away. */
const pitch = (east: number, width = 64, length = 100): Corners => ({
  topLeft: at(east - width / 2, length / 2),
  topRight: at(east + width / 2, length / 2),
  bottomRight: at(east + width / 2, -length / 2),
  bottomLeft: at(east - width / 2, -length / 2),
});
const points = (from: number, to: number, half = 48) =>
  Array.from({ length: 4000 }, (_, i) => at(from + ((i * 37) % 100) * ((to - from) / 100), (((i * 53) % 200) / 100 - 1) * half));

const a = pitch(0);
const b = pitch(70);
const frame = frameOf(a);
assert.ok(Math.abs(frame.lengthM - 100) < 0.1 && Math.abs(frame.widthM - 64) < 0.1);

// A right winger who stayed near the line of pitch A, with pitch B beside it.
assert.equal(bestPitch([b, a], points(20, 32)), 1);
// Two pitches with the same middle, one lengthwise and one across: only the lines tell.
const across: Corners = { topLeft: at(-50, -32), topRight: at(-50, 32), bottomRight: at(50, 32), bottomLeft: at(50, -32) };
assert.equal(bestPitch([across, a], points(-30, 30)), 1);
// A small pitch inside the big one.
const small = pitch(-10, 40, 60);
assert.equal(bestPitch([a, small], points(-28, 8, 28)), 1);
assert.equal(bestPitch([a, small], points(-30, 30)), 0);
// Played somewhere else, or no fields at all.
assert.equal(bestPitch([a], points(120, 160)), -1);
assert.equal(bestPitch([], points(0, 10)), -1);

assert.equal(shapeProblem(a), null);
assert.equal(shapeProblem({ topLeft: a.topRight, topRight: a.bottomRight, bottomRight: a.bottomLeft, bottomLeft: a.topLeft }), "turned");
assert.equal(shapeProblem({ ...a, topRight: at(55, 50) }), "skewed");
assert.equal(shapeProblem({ ...a, topRight: at(34, 52) }), null);

// One bad position does not move a corner.
const spot = middlePosition([at(0, 0), at(0.5, 0), at(-0.5, 0), at(0, 0.5), at(40, 40)]);
assert.ok(Math.abs(spot.latitude - LAT) * 111195 < 1);

const track = (seconds: number) => Array.from({ length: seconds * 10 }, (_, i) => ({ ms: i * 100, latitude: 51, longitude: 3 }));
assert.equal(isComplete({ points: track(600), ended: true }, 3_600_000), true);
assert.equal(isComplete({ points: track(3595), ended: false }, 3_600_000), true);
assert.equal(isComplete({ points: track(1800), ended: false }, 3_600_000), false);
assert.equal(isComplete({ points: [], ended: false }, 3_600_000), false);
assert.equal(sameEnd({ points: track(1800), ended: false }, { points: track(1801), ended: false }), true);
assert.equal(sameEnd({ points: track(1800), ended: false }, { points: track(900), ended: false }), false);
assert.equal(recordedMs({ startMs: 86_000_000, endMs: 1_000_000 }), 1_400_000);

console.log("Pitch and download checks: all good");
