import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTheme } from "./theme";
import { t } from "./i18n";

/*
 * Small animations for the moments the player waits on: searching for
 * vests, reading a vest and uploading a session. They follow the design
 * board "ATHLETE-XCEL animaties". When the phone asks for less motion
 * (accessibility setting), they stand still.
 */

const VEST_PATH = "M8 3l4 2 4-2 3.5 4.5-2.5 3V21H7V10.5l-2.5-3z";
const BLUE = "#2a78d6";

export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => alive && setReduce(value))
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

/** A value that runs 0 → 1 again and again, optionally starting later. */
function useLoop(duration: number, run: boolean, delay = 0, easing: (value: number) => number = Easing.linear) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) {
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true }));
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [run, duration, delay, easing, value]);
  return value;
}

/** Goes 0 → 1 → 0 (for blinking and gentle pulses). */
function useBreath(duration: number, run: boolean) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) {
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: duration / 2, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [run, duration, value]);
  return value;
}

function PhoneIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={7} y={2.5} width={10} height={19} rx={2.5} />
      <Path d="M11 18.5h2" />
    </Svg>
  );
}

function VestIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d={VEST_PATH} />
    </Svg>
  );
}

/* ---------- Searching for vests: waves around the phone ---------- */

function Wave({ delay, run, color }: { delay: number; run: boolean; color: string }) {
  const value = useLoop(2400, run, delay, Easing.out(Easing.quad));
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        width: 120,
        height: 120,
        borderRadius: 60,
        borderWidth: 2,
        borderColor: color,
        opacity: run ? value.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }) : 0.15,
        transform: [{ scale: run ? value.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1.9] }) : 1 }],
      }}
    />
  );
}

export function ScanPulse({ count, label }: { count: number; label?: string }) {
  const { c } = useTheme();
  const run = !useReduceMotion();
  const pulse = useBreath(2400, run);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t("Searching for vests…")}
      style={{ alignItems: "center", gap: 10, paddingVertical: 6 }}
    >
      <View style={{ width: "100%", height: 170, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <Wave delay={0} run={run} color={c.green} />
        <Wave delay={800} run={run} color={c.green} />
        <Wave delay={1600} run={run} color={c.green} />
        <Animated.View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            backgroundColor: c.green,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
          }}
        >
          <PhoneIcon size={30} color={c.onGreen} />
        </Animated.View>
      </View>
      <Text style={{ fontSize: 14, fontWeight: "700", color: c.green }}>
        {label ?? (count > 0 ? (count === 1 ? t("1 vest found") : t("{count} vests found", { count })) : t("Searching for vests…"))}
      </Text>
    </View>
  );
}

/* ---------- Reading a vest: positions flowing to the phone ---------- */

function FlowDot({ delay, run, distance, color }: { delay: number; run: boolean; distance: number; color: string }) {
  const value = useLoop(1500, run, delay);
  if (!run || distance <= 0) return null;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: 0,
        top: 6,
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: color,
        opacity: value.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, distance] }) }],
      }}
    />
  );
}

/** count: positions read so far; total: positions in the recording (when known). */
export function ReadFlow({ count, total, title }: { count: number; total: number | null; title?: string }) {
  const { c } = useTheme();
  const run = !useReduceMotion();
  const [width, setWidth] = useState(0);
  const blink = useBreath(1000, run);
  const bob = useBreath(1500, run);
  const share = total && total > 0 ? Math.max(0, Math.min(1, count / total)) : null;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("Reading the vest")}
      accessibilityValue={share === null ? undefined : { min: 0, max: 100, now: Math.round(share * 100) }}
      style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 18, padding: 16, gap: 18 }}
    >
      {!!title && <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{title}</Text>}
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 60, height: 60, borderRadius: 18, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
          <VestIcon size={34} color={c.green} />
          <Animated.View
            style={{
              position: "absolute",
              top: 8,
              right: 8,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: BLUE,
              opacity: run ? blink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.15] }) : 1,
            }}
          />
        </View>
        <View style={{ flex: 1, height: 20, marginHorizontal: 10, justifyContent: "center" }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          <View style={{ borderTopWidth: 2, borderStyle: "dashed", borderColor: c.line }} />
          {[0, 300, 600, 900, 1200].map((delay) => (
            <FlowDot key={delay} delay={delay} run={run} distance={width - 8} color={c.green} />
          ))}
        </View>
        <Animated.View
          style={{
            width: 60,
            height: 60,
            borderRadius: 18,
            backgroundColor: c.green,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ translateY: run ? bob.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) : 0 }],
          }}
        >
          <PhoneIcon size={30} color={c.onGreen} />
        </Animated.View>
      </View>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: c.ink }}>{t("Fetching positions")}</Text>
          <Text style={{ fontSize: 13, color: c.muted }}>
            {share === null ? t("{count} positions", { count }) : `${Math.round(share * 100)}%`}
          </Text>
        </View>
        <ProgressBar share={share} run={run} />
      </View>
    </View>
  );
}

function ProgressBar({ share, run }: { share: number | null; run: boolean }) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const slide = useLoop(1400, run && share === null, 0, Easing.inOut(Easing.quad));
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: "hidden" }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {share !== null ? (
        <View style={{ height: 8, borderRadius: 4, backgroundColor: c.green, width: `${Math.max(3, share * 100)}%` }} />
      ) : (
        <Animated.View
          style={{
            height: 8,
            width: "30%",
            borderRadius: 4,
            backgroundColor: c.green,
            transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.3, width] }) }],
          }}
        />
      )}
    </View>
  );
}

/* ---------- Uploading: a ring that fills, then a check ---------- */

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const RING = 2 * Math.PI * 44;

/** done: the server answered. Until then the ring creeps towards 90 %. */
export function UploadRing({ done, label }: { done: boolean; label?: string }) {
  const { c } = useTheme();
  const reduce = useReduceMotion();
  const fill = useRef(new Animated.Value(0)).current;
  const finish = useRef(new Animated.Value(0)).current;
  const bob = useBreath(900, !reduce && !done);

  useEffect(() => {
    if (done) {
      fill.stopAnimation();
      Animated.sequence([
        Animated.timing(fill, { toValue: 1, duration: reduce ? 0 : 300, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(finish, { toValue: 1, duration: reduce ? 0 : 450, easing: Easing.out(Easing.back(1.6)), useNativeDriver: false }),
      ]).start();
      return;
    }
    fill.setValue(0);
    finish.setValue(0);
    // No real progress comes back from the server: fill slowly, never quite to the end.
    const creep = Animated.timing(fill, { toValue: 0.9, duration: reduce ? 0 : 9000, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    creep.start();
    return () => creep.stop();
  }, [done, reduce, fill, finish]);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={done ? t("Uploaded") : t("Uploading…")}
      style={{ alignItems: "center", gap: 12, paddingVertical: 8 }}
    >
      <View style={{ width: 120, height: 120 }}>
        <Svg width={120} height={120} viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={44} fill={c.card} stroke={c.line} strokeWidth={6} />
          <AnimatedCircle cx={50} cy={50} r={finish.interpolate({ inputRange: [0, 1], outputRange: [0, 38] })} fill={c.green} />
          <AnimatedCircle
            cx={50}
            cy={50}
            r={44}
            fill="none"
            stroke={c.green}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={`${RING} ${RING}`}
            strokeDashoffset={fill.interpolate({ inputRange: [0, 1], outputRange: [RING, 0] })}
            transform="rotate(-90 50 50)"
          />
          <AnimatedPath
            d="M35 51 L46 62 L66 40"
            fill="none"
            stroke={c.onGreen}
            strokeWidth={7}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="44 44"
            strokeDashoffset={finish.interpolate({ inputRange: [0, 1], outputRange: [44, 0] })}
          />
        </Svg>
        {!done && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              alignItems: "center",
              justifyContent: "center",
              transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [3, -4] }) }],
            }}
          >
            <Svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke={c.green} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M12 19V5M6 11l6-6 6 6" />
            </Svg>
          </Animated.View>
        )}
      </View>
      <Text style={{ fontSize: 15, fontWeight: "800", color: done ? c.green : c.ink, textAlign: "center" }}>
        {label ?? (done ? t("Uploaded") : t("Uploading to ATHLETE-XCEL…"))}
      </Text>
    </View>
  );
}
