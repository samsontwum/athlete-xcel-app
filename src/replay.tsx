import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Path, Polyline, Rect } from "react-native-svg";
import { useTheme } from "./theme";
import { PITCH, PitchLines } from "./charts";
import { turnHalf, type AttackDirection } from "./shared/pitchHalves";
import type { TrackView } from "./shared/trackViews";
import { t } from "./i18n";

/*
 * Replay of a session, as on the website (components/MatchReplay): the
 * player as a dot on the pitch drawing, with the last 20 seconds as a
 * line. Positions are metres on the drawing, never GPS locations.
 */
const TRAIL_SECONDS = 20;
const RATES = [30, 60, 120] as const;

export default function Replay({ track, direction }: { track: TrackView; direction: AttackDirection | null }) {
  const { c } = useTheme();
  const { lengthM: L, widthM: W, stepSeconds } = track;
  const total = (track.along.length - 1) * stepSeconds;
  const first = useMemo(() => firstPosition(track), [track]);
  const [time, setTime] = useState(first);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<(typeof RATES)[number]>(60);
  const timeRef = useRef(time);

  useEffect(() => {
    timeRef.current = time;
  }, [time]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      if (last !== null) {
        const next = Math.min(total, timeRef.current + ((now - last) / 1000) * rate);
        timeRef.current = next;
        setTime(next);
        if (next >= total) {
          setPlaying(false);
          return;
        }
      }
      last = now;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, rate, total]);

  const turnAt = (at: number) => {
    if (!direction) return false;
    const half: 0 | 1 = track.pause && at >= track.pause[1] ? 1 : 0;
    return turnHalf(half, direction);
  };
  const position = (at: number) => {
    const exact = at / stepSeconds;
    const index = Math.floor(exact);
    const a = point(track, index);
    const b = point(track, Math.min(track.along.length - 1, index + 1));
    if (!a) return null;
    const fraction = exact - index;
    const x = b ? a.x + (b.x - a.x) * fraction : a.x;
    const y = b ? a.y + (b.y - a.y) * fraction : a.y;
    return turnAt(at) ? { x: L - x, y: W - y } : { x, y };
  };

  const here = position(time);
  const trail: string[] = [];
  for (let at = Math.max(0, time - TRAIL_SECONDS); at <= time; at += stepSeconds) {
    const p = position(at);
    if (p) trail.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  if (here) trail.push(`${here.x.toFixed(1)},${here.y.toFixed(1)}`);
  const speed = track.kmh[Math.round(time / stepSeconds)];
  const inPause = track.pause && time > track.pause[0] && time <= track.pause[1];
  const offPitch = !inPause && track.off.some(([from, to]) => time > from && time <= to);
  const status = inPause ? t("Half-time") : offPitch ? t("Off the pitch") : null;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: "900", color: c.ink }}>{t("Replay")}</Text>
        <Text style={{ fontSize: 11, color: c.muted, flexShrink: 1, textAlign: "right" }}>{t("The line shows the last 20 seconds.")}</Text>
      </View>
      <Svg viewBox={`-9 -9 ${L + 18} ${W + 18}`} style={{ width: "100%", aspectRatio: (L + 18) / (W + 18) }}>
        <Rect x={0} y={0} width={L} height={W} rx={0.8} fill={PITCH} />
        <PitchLines L={L} W={W} />
        {direction && (
          <Path
            d={`M${L / 2 - 6} ${W + 5} L${L / 2 + 5} ${W + 5} M${L / 2 + 2} ${W + 3} L${L / 2 + 5.5} ${W + 5} L${L / 2 + 2} ${W + 7}`}
            stroke={c.muted}
            strokeWidth={0.7}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {trail.length > 1 && <Polyline points={trail.join(" ")} fill="none" stroke={c.green} strokeOpacity={0.45} strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round" />}
        {here && <Circle cx={here.x} cy={here.y} r={1.6} fill={status ? "#9e9785" : "#0b7a44"} stroke="#ffffff" strokeWidth={0.5} />}
      </Svg>
      {direction && <Text style={{ fontSize: 11, color: c.muted, textAlign: "center" }}>{t("Both halves turned: the team attacks to the right.")}</Text>}

      <Scrubber value={time} total={total} track={track} onChange={(value) => setTime(value)} onStart={() => setPlaying(false)} />

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable
          onPress={() => {
            if (time >= total) setTime(first);
            setPlaying((value) => !value);
          }}
          style={{ backgroundColor: c.green, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 }}
        >
          <Text style={{ color: c.onGreen, fontWeight: "800" }}>{playing ? t("Pause") : t("Play")}</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: c.ink, fontVariant: ["tabular-nums"] }}>
            {clock(time)} · {Number.isFinite(speed) ? `${speed.toFixed(1).replace(".", ",")} km/h` : "–"}
          </Text>
          {status && <Text style={{ fontSize: 11, color: c.muted }}>{status}</Text>}
        </View>
        <View style={{ flexDirection: "row", borderWidth: 1, borderColor: c.line, borderRadius: 999, padding: 2 }}>
          {RATES.map((value) => (
            <Pressable key={value} onPress={() => setRate(value)} style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 999, backgroundColor: rate === value ? c.green : "transparent" }}>
              <Text style={{ fontSize: 12, fontWeight: "800", color: rate === value ? c.onGreen : c.muted }}>{`${value}×`}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text style={{ fontSize: 11, color: c.muted }}>
        {t("Grey on the time line: half-time or time off the pitch. We keep the route on the pitch drawing only, never the GPS location.")}
      </Text>
    </View>
  );
}

/* The time line: drag or tap to jump; grey bands for half-time and time off the pitch. */
function Scrubber({ value, total, track, onChange, onStart }: { value: number; total: number; track: TrackView; onChange: (value: number) => void; onStart: () => void }) {
  const { c } = useTheme();
  const width = useRef(1);
  const latest = useRef({ onChange, onStart, total });
  latest.current = { onChange, onStart, total };
  const at = (x: number) => Math.max(0, Math.min(latest.current.total, (x / width.current) * latest.current.total));
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        latest.current.onStart();
        latest.current.onChange(at(event.nativeEvent.locationX));
      },
      onPanResponderMove: (event) => latest.current.onChange(at(event.nativeEvent.locationX)),
    })
  ).current;
  const share = total > 0 ? value / total : 0;
  const periods = [...(track.pause ? [track.pause] : []), ...track.off];
  return (
    <View
      {...pan.panHandlers}
      onLayout={(event: LayoutChangeEvent) => {
        width.current = Math.max(1, event.nativeEvent.layout.width);
      }}
      style={{ height: 32, justifyContent: "center" }}
    >
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: c.line, overflow: "hidden" }}>
        {total > 0 &&
          periods.map(([from, to], index) => (
            <View key={index} style={{ position: "absolute", top: 0, bottom: 0, left: `${(from / total) * 100}%`, width: `${Math.max(0.5, ((to - from) / total) * 100)}%`, backgroundColor: "#bdb7a6" }} />
          ))}
        <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: `${share * 100}%`, backgroundColor: c.green, opacity: 0.6 }} />
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: `${share * 100}%`, marginLeft: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: c.card, borderWidth: 2, borderColor: c.green }} />
    </View>
  );
}

function point(track: TrackView, index: number) {
  const x = track.along[index];
  const y = track.across[index];
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

function firstPosition(track: TrackView) {
  for (let index = 0; index < track.along.length; index++) {
    if (point(track, index)) return index * track.stepSeconds;
  }
  return 0;
}

const clock = (seconds: number) => {
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
};
