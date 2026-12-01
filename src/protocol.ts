/*
 * Action Tracer Bluetooth protocol (from the manufacturer's Developer
 * Edition: BLE_Protocol.docx and their demo app "actionmark").
 *
 * The vest speaks the Nordic UART service: we write one command byte
 * (plus arguments) and the vest answers with notifications. Each answer
 * starts with a reply byte. Numbers are little-endian.
 *
 * Positions are 32-bit signed integers in 1/100000 of a minute:
 * degrees = raw / 6 000 000.
 */

export const SERVICE_UUID = "6E400001-B5A3-F393-E0A9-E50E24DCCA9E";
export const WRITE_UUID = "6E400002-B5A3-F393-E0A9-E50E24DCCA9E";
export const NOTIFY_UUID = "6E400003-B5A3-F393-E0A9-E50E24DCCA9E";

/** Names the vests advertise: "$ATP-C2130", older models "$ACT-…" or "$GPS-…". */
export const isVestName = (name: string | null | undefined) => !!name && /^\$(ATP|ACT|GPS)-/.test(name);

export const CMD = {
  status: 0x20,
  files: 0x30,
  pause: 0x36,
  start: 0x38,
  livePosition: 0x3a,
  /** Download one file: [0x42, id low, id high, hz] with hz 2 or 10. */
  download: 0x42,
} as const;

export const REPLY = {
  status: 0x21,
  files: 0x51,
  filesOld: 0x31,
  livePosition: 0x3b,
  data2hz: 0x43,
  data10hz: 0x44,
  /** 10 Hz, more than 6553.5 s after the start of the file. */
  data10hzLate: 0x45,
  end: 0x48,
} as const;

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const i32 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24);
const u32 = (b: Uint8Array, i: number) => i32(b, i) >>> 0;
const i8 = (value: number) => (value > 127 ? value - 256 : value);

export const toDegrees = (raw: number) => raw / 6_000_000;

export function downloadCommand(fileId: number, hz: 2 | 10 = 10): number[] {
  return [CMD.download, fileId & 0xff, (fileId >> 8) & 0xff, hz];
}

export type VestStatus = {
  version: number;
  volts: number;
  /** 0 to 100, from 3.3 V (empty) to 4.2 V (full). */
  batteryPercent: number;
  hasGps: boolean;
  recording: boolean;
};

export function parseStatus(b: Uint8Array): VestStatus | null {
  if (b[0] !== REPLY.status || b.length < 5) return null;
  const volts = u16(b, 2) / 100;
  const state = b[4];
  return {
    version: b[1],
    volts,
    batteryPercent: Math.round(Math.max(0, Math.min(1, (volts - 3.3) / 0.9)) * 100),
    hasGps: state === 1 || state === 3,
    recording: state === 2 || state === 3,
  };
}

export type VestFile = {
  id: number;
  /** Raw date field as sent (4 bytes); the meaning is checked against a real vest. */
  startDateRaw: number;
  /** Milliseconds since midnight UTC. */
  startMs: number;
  endDateRaw: number;
  endMs: number;
  /** Number of position records. */
  length: number;
  state: "ready" | "recording" | "done";
};

/** One "files" answer holds up to 8 files of 21 bytes each. */
export function parseFiles(b: Uint8Array): VestFile[] | null {
  if (b[0] !== REPLY.files && b[0] !== REPLY.filesOld) return null;
  const files: VestFile[] = [];
  for (let i = 1; i + 21 <= b.length; i += 21) {
    const flags = b[i + 20];
    const code = flags & 0x7f;
    files.push({
      startDateRaw: u32(b, i),
      startMs: u32(b, i + 4),
      endDateRaw: u32(b, i + 8),
      endMs: u32(b, i + 12),
      length: u16(b, i + 16) + (flags & 0x80 ? 65536 : 0),
      id: u16(b, i + 18),
      state: code === 2 ? "done" : code === 1 ? "recording" : "ready",
    });
  }
  return files;
}

export type LivePosition = { latitude: number; longitude: number; utcMs: number };

export function parseLivePosition(b: Uint8Array): LivePosition | null {
  if (b[0] !== REPLY.livePosition || b.length < 13) return null;
  return { latitude: toDegrees(i32(b, 1)), longitude: toDegrees(i32(b, 5)), utcMs: u32(b, 9) };
}

/** One position: milliseconds after the start of the file, and degrees. */
export type TrackPoint = { ms: number; latitude: number; longitude: number };

/*
 * A data packet: the time (2 bytes) and an absolute position (8 bytes),
 * then pairs of signed byte deltas, one pair per step. A pair whose first
 * byte is -128 is a jump in time: the second byte says how many steps.
 *
 * As in the manufacturer's demo app (the document differs here):
 *   10 Hz (0x44/0x45): time in 0.1 s, a step is 100 ms, delta × 2;
 *   2 Hz (0x43): time in 0.5 s, a step is 500 ms, delta × 8.
 */
export function parseData(b: Uint8Array): TrackPoint[] | null {
  const kind = b[0];
  if (kind !== REPLY.data10hz && kind !== REPLY.data10hzLate && kind !== REPLY.data2hz) return null;
  if (b.length < 11) return [];
  const step = kind === REPLY.data2hz ? 500 : 100;
  const factor = kind === REPLY.data2hz ? 8 : 2;
  let ms = u16(b, 1) * step + (kind === REPLY.data10hzLate ? 65536 * 100 : 0);
  let lat = i32(b, 3);
  let lon = i32(b, 7);
  const points: TrackPoint[] = [{ ms, latitude: toDegrees(lat), longitude: toDegrees(lon) }];
  for (let n = 11; n + 1 < b.length; n += 2) {
    ms += step;
    const a = i8(b[n]);
    if (a === -128) {
      ms += b[n + 1] * step;
      continue;
    }
    lat += a * factor;
    lon += i8(b[n + 1]) * factor;
    points.push({ ms, latitude: toDegrees(lat), longitude: toDegrees(lon) });
  }
  return points;
}

/** Distance in metres between two positions (good enough on a pitch). */
export function metresBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude) * Math.cos(toRad((a.latitude + b.latitude) / 2));
  return Math.sqrt(dLat * dLat + dLon * dLon) * R;
}
