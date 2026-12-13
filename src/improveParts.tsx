import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useTheme } from "./theme";
import { Label, Muted, Strong } from "./ui";
import { t } from "./i18n";
import { AREA_TEXTS, NOT_MEDICAL, WARM_UP, type Area, type Exercise, type Level } from "./improve";
import { METRICS, type MetricKey } from "./metricInfo";

/* One exercise: tap to see how to do it and how much, for the player's age. */
export function ExerciseCard({ exercise, level }: { exercise: Exercise; level: Level }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={() => setOpen(!open)}
      style={({ pressed }) => ({ borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 11, gap: 6, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 15, fontWeight: "800", color: c.ink }}>{t(exercise.title)}</Text>
        <Text style={{ fontSize: 18, color: c.muted }}>{open ? "–" : "+"}</Text>
      </View>
      {open && (
        <>
          <Text style={{ fontSize: 14, color: c.ink, lineHeight: 20 }}>{t(exercise.how)}</Text>
          <View style={{ alignSelf: "flex-start", backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: c.green }}>{t("For you: {dose}", { dose: t(exercise.dose[level]) })}</Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

/* The exercises of one area, with why it matters and a safety note. */
export function AreaExercises({ area, level, showWhy = true }: { area: Area; level: Level; showWhy?: boolean }) {
  const text = AREA_TEXTS[area];
  return (
    <View style={{ gap: 4 }}>
      {showWhy && <Muted>{t(text.why)}</Muted>}
      <View>
        {text.exercises.map((exercise) => (
          <ExerciseCard key={exercise.title} exercise={exercise} level={level} />
        ))}
      </View>
      <Muted>{t(text.note)}</Muted>
    </View>
  );
}

export function SafetyNotes() {
  return (
    <View style={{ gap: 4 }}>
      <Muted>{t(WARM_UP)}</Muted>
      <Muted>{t(NOT_MEDICAL)}</Muted>
    </View>
  );
}

/* "What does this mean?": a sheet from the bottom with the explanation of one number. */
export function MetricSheet({
  metric,
  value,
  average,
  level,
  onClose,
}: {
  metric: MetricKey | null;
  /** The number as shown, with its unit. */
  value?: string;
  /** The player's own average, as shown, when there are enough sessions. */
  average?: string | null;
  level: Level;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const text = metric ? METRICS[metric] : null;
  return (
    <Modal visible={!!text} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel={t("Close")} onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} />
      {text && (
        <View style={{ maxHeight: "80%", backgroundColor: c.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10 }}>
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, marginBottom: 8 }} />
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 36, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
              <Text style={{ flex: 1, fontSize: 22, fontWeight: "900", color: c.ink }}>{t(text.title)}</Text>
              {!!value && <Text style={{ fontSize: 20, fontWeight: "900", color: c.green }}>{value}</Text>}
            </View>
            {!!average && <Muted>{t("Your average: {value}", { value: average })}</Muted>}
            <Label>{t("What is it?")}</Label>
            <Text style={{ fontSize: 15, color: c.ink, lineHeight: 21 }}>{t(text.what)}</Text>
            <Label>{t("How do we measure it?")}</Label>
            <Text style={{ fontSize: 15, color: c.ink, lineHeight: 21 }}>{t(text.how)}</Text>
            <Label>{t("Why does it matter?")}</Label>
            <Text style={{ fontSize: 15, color: c.ink, lineHeight: 21 }}>{t(text.why)}</Text>
            {text.area && (
              <>
                <Label>{t("Exercises to improve")}</Label>
                <Strong>{t(AREA_TEXTS[text.area].title)}</Strong>
                <AreaExercises area={text.area} level={level} showWhy={false} />
                <SafetyNotes />
              </>
            )}
            <Pressable onPress={onClose} style={{ alignSelf: "center", paddingVertical: 12, paddingHorizontal: 24 }}>
              <Text style={{ color: c.green, fontWeight: "800", fontSize: 15 }}>{t("Close")}</Text>
            </Pressable>
          </ScrollView>
        </View>
      )}
    </Modal>
  );
}
