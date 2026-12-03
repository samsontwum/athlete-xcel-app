import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../../theme";
import { initialsOf } from "../../shared/clubData";
import type { LoadStatus } from "../../shared/training";
import { locale } from "../../i18n";

/* Small pieces shared by the trainer screens, in the new style. */

export function Avatar({ name, size = 40 }: { name: string | null; size?: number }) {
  const { c, dark } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: dark ? "#1f3a2b" : "#e6f2ea", alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: size * 0.38, fontWeight: "900", color: c.green }}>{initialsOf(name)}</Text>
    </View>
  );
}

export function SoftTile({ value, label, tone, onPress }: { value: string; label: string; tone: "mint" | "sun" | "sky"; onPress?: () => void }) {
  const { c, dark } = useTheme();
  const colors = {
    mint: dark ? ["#1f3a2b", "#2f6b48"] : ["#d8f5e3", "#73cf98"],
    sun: dark ? ["#3a3320", "#6b5a2a"] : ["#fbeec7", "#f0c75a"],
    sky: dark ? ["#1e2c3d", "#35577d"] : ["#dcebfb", "#8fbbe9"],
  }[tone];
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, height: 124, borderRadius: 24, backgroundColor: colors[0], padding: 16, justifyContent: "flex-end", overflow: "hidden", opacity: pressed ? 0.8 : 1 })}
    >
      <Svg width={110} height={100} viewBox="0 0 120 110" style={{ position: "absolute", right: -8, top: -10 }}>
        <Path d="M20 0c10 18 40 12 46 30s-30 22-20 40 46 6 60 24" fill="none" stroke={colors[1]} strokeWidth={9} strokeLinecap="round" />
      </Svg>
      <Text style={{ fontSize: 34, fontWeight: "800", color: c.ink }}>{value}</Text>
      <Text numberOfLines={2} style={{ fontSize: 14, fontWeight: "600", color: c.ink, marginTop: 2 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A rounded group of rows, like the lists in the new design. */
export function Group({ children }: { children: ReactNode }) {
  const { c, dark } = useTheme();
  return <View style={{ backgroundColor: dark ? c.card : "#f2f0ea", borderRadius: 24, overflow: "hidden" }}>{children}</View>;
}

export function GroupRow({ first, onPress, children }: { first?: boolean; onPress?: () => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}
    >
      {children}
    </Pressable>
  );
}

export function Heading({ children, right }: { children: string; right?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8 }}>
      <Text style={{ fontSize: 18, fontWeight: "800", color: c.ink }}>{children}</Text>
      {right}
    </View>
  );
}

/* The load statuses of lib/training, as small coloured labels. */
export const LOAD_COLORS: Record<LoadStatus, { bg: string; fg: string }> = {
  risk: { bg: "#fde4df", fg: "#a32a14" },
  watch: { bg: "#fdf0cc", fg: "#7a5900" },
  good: { bg: "#dcf2e4", fg: "#0a6b3c" },
  low: { bg: "#e3edf9", fg: "#1c5cab" },
};

export function Chip({ label, status }: { label: string; status: LoadStatus }) {
  const color = LOAD_COLORS[status];
  return (
    <View style={{ backgroundColor: color.bg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ fontSize: 12, fontWeight: "800", color: color.fg }}>{label}</Text>
    </View>
  );
}

export const one = (value: number | null | undefined, digits = 1) => (value === null || value === undefined ? "–" : value.toFixed(digits).replace(".", locale === "en-GB" ? "." : ","));
