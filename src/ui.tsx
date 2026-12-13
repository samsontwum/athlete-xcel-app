import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { RADIUS, useTheme } from "./theme";
import { t } from "./i18n";

/* Small building blocks in the ATHLETE-XCEL style, light and dark. */

export function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 130 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Brand() {
  const { c } = useTheme();
  return <Text style={{ fontSize: 13, fontWeight: "900", letterSpacing: 2, color: c.green, marginTop: 8 }}>ATHLETE-XCEL</Text>;
}

export function Title({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 26, fontWeight: "900", color: c.ink }}>{children}</Text>;
}

export function Section({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 16, fontWeight: "800", marginTop: 8, color: c.ink }}>{children}</Text>;
}

export function Label({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: c.green, textTransform: "uppercase" }}>{children}</Text>;
}

export function Strong({ children, color }: { children: ReactNode; color?: string }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 16, fontWeight: "800", color: color ?? c.ink }}>{children}</Text>;
}

export function Muted({ children, center }: { children: ReactNode; center?: boolean }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 13, color: c.muted, textAlign: center ? "center" : "left" }}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 14, color: c.error }}>{children}</Text>;
}

export function Card({ children, onPress, disabled, style }: { children: ReactNode; onPress?: () => void; disabled?: boolean; style?: ViewStyle }) {
  const { c } = useTheme();
  const base: ViewStyle = { backgroundColor: c.card, borderRadius: RADIUS, borderWidth: 1, borderColor: c.line, padding: 14, gap: 6 };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [base, style, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

export function Button({ label, onPress, disabled, secondary }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { backgroundColor: secondary ? "transparent" : c.green, borderRadius: 999, paddingVertical: 13, paddingHorizontal: 18, alignItems: "center", marginTop: 4 },
        secondary && { borderWidth: 1, borderColor: c.green },
        (disabled || pressed) && { opacity: disabled ? 0.5 : 0.8 },
      ]}
    >
      <Text style={{ color: secondary ? c.green : c.onGreen, fontWeight: "800", fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function Back({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: 6 }}>
      <Text style={{ color: c.green, fontWeight: "800" }}>← {t("Back")}</Text>
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  const { c } = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.muted}
      {...props}
      style={[{ backgroundColor: c.card, color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }, props.style]}
    />
  );
}

/** A row of options of which one is chosen. */
export function Choice<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={{ flex: 1, borderWidth: 1, borderColor: c.green, backgroundColor: on ? c.green : "transparent", borderRadius: 999, paddingVertical: 9, alignItems: "center" }}
          >
            <Text style={{ color: on ? c.onGreen : c.green, fontWeight: "800", fontSize: 13 }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Busy({ text }: { text: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <ActivityIndicator color={c.green} />
      <Text style={{ fontSize: 13, color: c.muted }}>{text}</Text>
    </View>
  );
}

/** A number with a small label, for statistics. With onInfo, tapping it explains the number. */
export function Stat({ label, value, unit, onInfo }: { label: string; value: string; unit?: string; onInfo?: () => void }) {
  const { c } = useTheme();
  const body = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ flex: 1, fontSize: 12, color: c.muted }}>{label}</Text>
        {onInfo && (
          <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.2, borderColor: c.muted, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 10, fontWeight: "900", color: c.muted, lineHeight: 12 }}>i</Text>
          </View>
        )}
      </View>
      <Text style={{ fontSize: 22, fontWeight: "900", color: c.ink }}>
        {value}
        {unit ? <Text style={{ fontSize: 12, fontWeight: "700", color: c.muted }}> {unit}</Text> : null}
      </Text>
    </>
  );
  const box: ViewStyle = { flexBasis: "47%", flexGrow: 1, backgroundColor: c.card, borderRadius: RADIUS, borderWidth: 1, borderColor: c.line, padding: 12 };
  if (!onInfo) return <View style={box}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityHint={t("What does this mean?")} onPress={onInfo} style={({ pressed }) => [box, pressed && { opacity: 0.7 }]}>
      {body}
    </Pressable>
  );
}
