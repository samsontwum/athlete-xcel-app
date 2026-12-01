import { parseData, parseFiles, parseStatus, toDegrees, downloadCommand } from "./protocol.ts";
const le32 = (v: number) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
// status: version 3, 4.06 V, gps+recording
console.log(parseStatus(new Uint8Array([0x21, 3, 0x96, 0x01, 3])));
// one file
const f = [0x51, ...le32(1108), ...le32(48513000), ...le32(1108), ...le32(55522600), 0x10, 0x27, 5, 0, 0x82];
console.log(parseFiles(new Uint8Array(f)));
// data 10 Hz: Knesselare approx 51.1458 N, 3.4015 E
const lat = Math.round(51.1458 * 6_000_000), lon = Math.round(3.4015 * 6_000_000);
const pkt = new Uint8Array([0x44, 10, 0, ...le32(lat), ...le32(lon), 5, 0xfb, 0x80, 3, 0xff, 1]);
const pts = parseData(pkt)!;
console.log(pts.map(p => [p.ms, p.latitude.toFixed(7), p.longitude.toFixed(7)]));
// negative longitude (Ghana west? Accra is -0.2)
const pkt2 = new Uint8Array([0x44, 0, 0, ...le32(Math.round(5.6 * 6e6)), ...le32(Math.round(-0.2 * 6e6))]);
console.log(parseData(pkt2));
console.log(downloadCommand(0x1234));
