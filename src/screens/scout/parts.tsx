import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useTheme } from "../../theme";
import { Avatar } from "../team/common";
import { t } from "../../i18n";
import type { Decision, ScoutPlayer } from "../../scout";
import { positionGroup } from "../../shared/positions";

/* Small building blocks shared by the scout screens. */

export const DECISION_LABEL: Record<Decision, string> = { shortlist: "Shortlist", monitor: "Watching", pass: "Passed" };

/** "Winger · 19 years" */
export function playerMeta(player: ScoutPlayer) {
  const group = positionGroup(player.profile.position);
  return [
    group !== "Unknown" ? t(group) : player.profile.position,
    player.age !== null ? t("{age} years", { age: player.age }) : null,
    player.profile.current_club,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function PlayerRow({
  player,
  meta,
  right,
  tone,
  onPress,
  first,
}: {
  player: ScoutPlayer;
  meta?: string;
  right?: string;
  tone?: "green" | "gold";
  onPress: () => void;
  first?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 11,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: c.line,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Avatar name={player.profile.full_name} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>
          {player.profile.full_name ?? t("Unnamed player")}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted }}>
          {meta ?? playerMeta(player)}
        </Text>
      </View>
      {!!right && (
        <Text style={{ fontSize: 15, fontWeight: "900", color: tone === "gold" ? c.gold : tone === "green" ? c.green : c.ink }}>{right}</Text>
      )}
      <Text style={{ fontSize: 20, color: c.muted }}>›</Text>
    </Pressable>
  );
}

/** A row of chips that scrolls sideways when it does not fit. */
export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityState={{ selected: on }}
            style={{ borderWidth: 1, borderColor: on ? c.green : c.line, backgroundColor: on ? c.green : "transparent", borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12 }}
          >
            <Text style={{ color: on ? c.onGreen : c.ink, fontWeight: "800", fontSize: 13 }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 14, color: c.muted, textAlign: "center", paddingVertical: 14 }}>{children}</Text>;
}

export function DecisionPill({ decision }: { decision: Decision }) {
  const { c, dark } = useTheme();
  const bg = decision === "shortlist" ? (dark ? "#1f3a2b" : "#e6f2ea") : decision === "monitor" ? (dark ? "#3a3320" : "#fbeec7") : c.line;
  const fg = decision === "shortlist" ? c.green : decision === "monitor" ? c.gold : c.muted;
  return (
    <Text style={{ alignSelf: "flex-start", backgroundColor: bg, color: fg, fontSize: 11, fontWeight: "900", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" }}>
      {t(DECISION_LABEL[decision])}
    </Text>
  );
}
