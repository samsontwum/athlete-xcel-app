import { Text, View } from "react-native";
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";
import { useTheme } from "./theme";
import { Muted } from "./ui";
import { HEAT_STEPS, ZONE_COLORS, heatStep, intensityTrend, type HeatmapView, type IntensityView, type SprintsView, type ZonesView } from "./shared/trackViews";
import { COMPARE_METRICS, compareScore, type CompareProfile } from "./shared/playerCompare";
import { t } from "./i18n";

/*
 * The charts of one session, drawn like the website (components/
 * SessionCharts): heat map, sprint map, metres per 5 minutes and speed
 * zones. The pitch keeps its light colour in dark mode, as on paper.
 */
export const PITCH = "#f3f1e8";
const LINE = "#9e9785";
const HOT = "#eb6834";

function Heading({ title, right }: { title: string; right?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <Text style={{ fontSize: 15, fontWeight: "900", color: c.ink }}>{title}</Text>
      {right}
    </View>
  );
}

const Small = ({ children }: { children: React.ReactNode }) => {
  const { c } = useTheme();
  return <Text style={{ fontSize: 11, color: c.muted }}>{children}</Text>;
};

export function PitchLines({ L, W }: { L: number; W: number }) {
  const penaltyDepth = Math.min(16.5, L * 0.16);
  const penaltyWidth = Math.min(40.3, W * 0.6);
  const circle = Math.min(9.15, W * 0.14);
  return (
    <G fill="none" stroke={LINE} strokeWidth={0.35}>
      <Rect x={0} y={0} width={L} height={W} rx={0.8} />
      <Line x1={L / 2} y1={0} x2={L / 2} y2={W} />
      <Circle cx={L / 2} cy={W / 2} r={circle} />
      <Rect x={0} y={(W - penaltyWidth) / 2} width={penaltyDepth} height={penaltyWidth} />
      <Rect x={L - penaltyDepth} y={(W - penaltyWidth) / 2} width={penaltyDepth} height={penaltyWidth} />
    </G>
  );
}

const time = (seconds: number) => (seconds >= 60 ? t("{min} min {sec} s", { min: Math.floor(seconds / 60), sec: seconds % 60 }) : t("{sec} s", { sec: seconds }));
const kmh = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ","));

export function Heatmap({ view, play, title }: { view: HeatmapView; play?: boolean; title?: string }) {
  const { columns, rows, lengthM: L, widthM: W, cells } = view;
  const max = Math.max(...cells);
  const cw = L / columns;
  const ch = W / rows;
  return (
    <View style={{ gap: 6 }}>
      <Heading
        title={title ?? t("Heat map")}
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Small>{t("Less")}</Small>
            <View style={{ flexDirection: "row", borderRadius: 2, overflow: "hidden" }}>
              {HEAT_STEPS.map((color) => (
                <View key={color} style={{ width: 12, height: 8, backgroundColor: color }} />
              ))}
            </View>
            <Small>{t("More")}</Small>
          </View>
        }
      />
      <Svg viewBox={`-1.5 -1.5 ${L + 3} ${W + 3}`} style={{ width: "100%", aspectRatio: (L + 3) / (W + 3) }}>
        <Rect x={0} y={0} width={L} height={W} rx={0.8} fill={PITCH} />
        {cells.map((value, index) => {
          const step = heatStep(value, max);
          if (step < 0) return null;
          return (
            <Rect
              key={index}
              x={(index % columns) * cw + 0.25}
              y={Math.floor(index / columns) * ch + 0.25}
              width={cw - 0.5}
              height={ch - 0.5}
              rx={0.6}
              fill={HEAT_STEPS[step]}
            />
          );
        })}
        <PitchLines L={L} W={W} />
        {play && (
          <Path
            d={`M${L / 2 - 7} ${W / 2} L${L / 2 + 6} ${W / 2} M${L / 2 + 2} ${W / 2 - 3.5} L${L / 2 + 6.5} ${W / 2} L${L / 2 + 2} ${W / 2 + 3.5}`}
            stroke="#111111"
            strokeOpacity={0.7}
            strokeWidth={1.1}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </Svg>
      {play ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Small>{t("Own goal")}</Small>
          <Small>{t("Opponent's goal")}</Small>
        </View>
      ) : (
        <Small>{t("Pitch from the vest app, {length} × {width} m. Teams change ends at half-time.", { length: Math.round(L), width: Math.round(W) })}</Small>
      )}
    </View>
  );
}

/** Sprints drawn at full strength; the others stay faint so the map stays readable. */
const SPRINTS_IN_FOCUS = 8;

function arrowHead(x0: number, y0: number, x1: number, y1: number, size: number) {
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const back = (a: number) => `${x1 - size * Math.cos(angle + a)},${y1 - size * Math.sin(angle + a)}`;
  return `${x1},${y1} ${back(0.45)} ${back(-0.45)}`;
}

export function SprintMap({ view, lengthM: L, widthM: W }: { view: SprintsView; lengthM: number; widthM: number }) {
  const { c } = useTheme();
  const fastest = view.sprints.reduce<SprintsView["sprints"][number] | null>((best, sprint) => (!best || sprint.topKmh > best.topKmh ? sprint : best), null);
  const minute = (seconds: number) => Math.floor(seconds / 60) + 1;
  const highlighted = new Set([...view.sprints].sort((a, b) => b.topKmh - a.topKmh).slice(0, SPRINTS_IN_FOCUS));
  const crowded = view.sprints.length > SPRINTS_IN_FOCUS;
  return (
    <View style={{ gap: 6 }}>
      <Heading
        title={t("Sprint map")}
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: "#111111" }} />
              <Small>{t("Sprint")}</Small>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: HOT }} />
              <Small>{t("Fastest")}</Small>
            </View>
          </View>
        }
      />
      {view.sprints.length === 0 ? (
        <View style={{ backgroundColor: c.canvas, borderRadius: 12, paddingVertical: 22 }}>
          <Muted center>{t("No sprints in this session.")}</Muted>
        </View>
      ) : (
        <Svg viewBox={`-1.5 -1.5 ${L + 3} ${W + 3}`} style={{ width: "100%", aspectRatio: (L + 3) / (W + 3) }}>
          <Rect x={0} y={0} width={L} height={W} rx={0.8} fill={PITCH} />
          <PitchLines L={L} W={W} />
          {[...view.sprints]
            .sort((a, b) => Number(highlighted.has(a)) - Number(highlighted.has(b)))
            .map((sprint, index) => {
              const hot = sprint === fastest;
              const color = hot ? HOT : "#111111";
              return (
                <G key={index} opacity={crowded && !highlighted.has(sprint) ? 0.28 : 1}>
                  <Line x1={sprint.x0} y1={sprint.y0} x2={sprint.x1} y2={sprint.y1} stroke={color} strokeWidth={hot ? 0.9 : 0.55} strokeLinecap="round" />
                  <Polygon points={arrowHead(sprint.x0, sprint.y0, sprint.x1, sprint.y1, hot ? 2.6 : 2)} fill={color} />
                  <Circle cx={sprint.x0} cy={sprint.y0} r={hot ? 0.9 : 0.65} fill="#ffffff" stroke={color} strokeWidth={0.35} />
                </G>
              );
            })}
        </Svg>
      )}
      <Small>
        {crowded ? `${t("The {count} fastest sprints are dark.", { count: SPRINTS_IN_FOCUS })} ` : ""}
        {fastest
          ? t("{count} sprints of at least 1 second above {speed} km/h. Fastest: {top} km/h in minute {minute}.", {
              count: view.sprints.length,
              speed: kmh(view.minKmh),
              top: fastest.topKmh.toFixed(1),
              minute: minute(fastest.atSeconds),
            })
          : t("A sprint counts from {speed} km/h for at least 1 second.", { speed: kmh(view.minKmh) })}
      </Small>
    </View>
  );
}

export function Intensity({ view }: { view: IntensityView }) {
  const { c } = useTheme();
  const values = view.metres;
  const blockMinutes = Math.round(view.blockSeconds / 60);
  const top = Math.max(100, Math.ceil(Math.max(...values) / 100) * 100);
  const full = values.length > 1 ? values.slice(0, -1) : values;
  const average = full.reduce((sum, value) => sum + value, 0) / full.length;
  const trend = intensityTrend(view);
  const width = 320;
  const height = 150;
  const left = 34;
  const bottom = 128;
  const topY = 10;
  const slot = (width - left - 4) / values.length;
  const barWidth = Math.max(3, slot - 4);
  const y = (value: number) => bottom - (value / top) * (bottom - topY);
  return (
    <View style={{ gap: 6 }}>
      <Heading title={t("Metres per {minutes} minutes", { minutes: blockMinutes })} />
      <Svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", aspectRatio: width / height }}>
        {[0, top / 2, top].map((tick) => (
          <G key={tick}>
            <Line x1={left} x2={width - 4} y1={y(tick)} y2={y(tick)} stroke={c.line} strokeWidth={1} />
            <SvgText x={left - 6} y={y(tick) + 3.5} textAnchor="end" fontSize={10} fill={c.muted}>
              {String(tick)}
            </SvgText>
          </G>
        ))}
        {values.map((value, index) => {
          const x = left + index * slot + 2;
          const barTop = Math.min(y(value), bottom - 3);
          const last = index === values.length - 1 && values.length > 1;
          return (
            <G key={index}>
              <Path
                d={`M${x},${bottom} V${barTop + 3} Q${x},${barTop} ${x + 3},${barTop} H${x + barWidth - 3} Q${x + barWidth},${barTop} ${x + barWidth},${barTop + 3} V${bottom} Z`}
                fill={last ? "#9fc9b1" : c.green}
              />
              {(index % 3 === 0 || index === values.length - 1) && (
                <SvgText x={x + barWidth / 2} y={bottom + 13} textAnchor="middle" fontSize={10} fill={c.muted}>
                  {`${(index + 1) * blockMinutes}'`}
                </SvgText>
              )}
            </G>
          );
        })}
        <Line x1={left} x2={width - 4} y1={y(average)} y2={y(average)} stroke={c.ink} strokeWidth={1.2} strokeDasharray="4 3" />
      </Svg>
      <Small>
        {t("Dashed line: average {metres} m.", { metres: Math.round(average) })}{" "}
        {trend !== null && Math.abs(trend) >= 8
          ? trend < 0
            ? t("At the end {percent}% less than at the start.", { percent: Math.abs(trend) })
            : t("At the end {percent}% more than at the start.", { percent: trend })
          : trend !== null
            ? t("Steady from start to end.")
            : ""}
      </Small>
    </View>
  );
}

export function SpeedZones({ view }: { view: ZonesView }) {
  const { c } = useTheme();
  const names = [t("Standing and walking"), t("Jogging"), t("Running"), t("Sprinting"), t("Top sprint")];
  const total = view.seconds.reduce((sum, value) => sum + value, 0);
  const max = Math.max(1, ...view.seconds);
  const range = (index: number) =>
    index === view.fromKmh.length - 1 ? t("from {from} km/h", { from: kmh(view.fromKmh[index]) }) : `${kmh(view.fromKmh[index])}–${kmh(view.fromKmh[index + 1])} km/h`;
  return (
    <View style={{ gap: 8 }}>
      <Heading title={t("Speed zones")} />
      {view.seconds.map((seconds, index) => (
        <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 112 }}>
            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", color: c.ink }}>
              {names[index] ?? `${index + 1}`}
            </Text>
            <Small>{range(index)}</Small>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ width: `${Math.max(1, (seconds / max) * 100)}%`, height: 12, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: ZONE_COLORS[index] }} />
          </View>
          <View style={{ width: 70, alignItems: "flex-end" }}>
            <Text style={{ fontSize: 12, fontWeight: "800", color: c.ink }}>{total ? Math.round((seconds / total) * 100) : 0}%</Text>
            <Small>{time(seconds)}</Small>
          </View>
        </View>
      ))}
      <Small>{t("Share of the session time in each speed zone.")}</Small>
    </View>
  );
}

/* ---------- Radar: this session against the average (components/PlayerCompare) ---------- */

export const COMPARE_COLORS = ["#2a78d6", "#eb6834"] as const;

export function CompareRadar({ profiles }: { profiles: [CompareProfile, CompareProfile] }) {
  const { c } = useTheme();
  const radius = 92;
  const count = COMPARE_METRICS.length;
  const angle = (index: number) => -Math.PI / 2 + (index * 2 * Math.PI) / count;
  const point = (index: number, fraction: number) => [Math.cos(angle(index)) * radius * fraction, Math.sin(angle(index)) * radius * fraction] as const;
  return (
    <Svg viewBox="-190 -130 380 260" style={{ width: "100%", aspectRatio: 380 / 260 }}>
      {[0.25, 0.5, 0.75, 1].map((fraction) => (
        <Polygon key={fraction} points={COMPARE_METRICS.map((_, index) => point(index, fraction).join(",")).join(" ")} fill="none" stroke={c.line} strokeWidth={1} />
      ))}
      {COMPARE_METRICS.map((metric, index) => {
        const [x, y] = point(index, 1);
        const [lx, ly] = point(index, 1.18);
        return (
          <G key={metric.key}>
            <Line x1={0} y1={0} x2={x} y2={y} stroke={c.line} strokeWidth={1} />
            <SvgText x={lx} y={ly + 4} textAnchor={Math.abs(lx) < 4 ? "middle" : lx > 0 ? "start" : "end"} fontSize={11} fontWeight="700" fill={c.ink}>
              {t(metric.label)}
            </SvgText>
          </G>
        );
      })}
      <SvgText x={4} y={-radius * 0.5 - 3} fontSize={9} fill={c.muted}>
        50
      </SvgText>
      <SvgText x={4} y={-radius - 3} fontSize={9} fill={c.muted}>
        100
      </SvgText>
      {[1, 0].map((which) => {
        const profile = profiles[which];
        if (profile.sessions === 0) return null;
        const points = COMPARE_METRICS.map((metric, index) => point(index, compareScore(metric.key, profile.values[metric.key]) / 100));
        return (
          <G key={which}>
            <Polygon points={points.map((p) => p.join(",")).join(" ")} fill={COMPARE_COLORS[which]} fillOpacity={0.14} stroke={COMPARE_COLORS[which]} strokeWidth={2} strokeLinejoin="round" />
            {points.map(([x, y], index) => (
              <Circle key={index} cx={x} cy={y} r={3.5} fill={COMPARE_COLORS[which]} stroke="#ffffff" strokeWidth={1.5} />
            ))}
          </G>
        );
      })}
    </Svg>
  );
}
