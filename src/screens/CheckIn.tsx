import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Back, Busy, Button, Card, ErrorText, Input, Label, Muted, Page, Strong, Title } from "../ui";
import { addDays, belgianDay, loadWellness, QUESTIONS, saveWellness, setWellness, type WellnessCheck, type WellnessKey, type WellnessSettings } from "../wellness";
import { locale, t } from "../i18n";

/* The daily check-in: switch it on, answer four questions, see the last 7 days. */
export default function CheckIn({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { c } = useTheme();
  const [settings, setSettings] = useState<WellnessSettings | null>(null);
  const [checks, setChecks] = useState<WellnessCheck[]>([]);
  const [answers, setAnswers] = useState<Record<WellnessKey, number | null>>({ mood: null, sleep: null, energy: null, body: null });
  const [note, setNote] = useState("");
  const [share, setShare] = useState(true);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const today = belgianDay();

  const load = useCallback(async () => {
    try {
      const data = await loadWellness(userId);
      setSettings(data.settings);
      setChecks(data.checks);
    } catch {
      setError(t("Something went wrong. Try again in a moment."));
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const todays = checks.find((check) => check.day === today) ?? null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch {
      setError(t("Something went wrong. Try again in a moment."));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (Object.values(answers).some((value) => value === null)) return setError(t("Answer the four questions."));
    await run(async () => {
      await saveWellness(answers as Record<WellnessKey, number>, settings?.share ? note.trim() || null : null);
      setEditing(false);
      setNote("");
    });
  }

  function switchOff() {
    Alert.alert(t("Switch off and delete all your answers?"), "", [
      { text: t("Keep"), style: "cancel" },
      { text: t("Switch off"), style: "destructive", onPress: () => run(() => setWellness(false, false)) },
    ]);
  }

  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => ({ day, check: checks.find((c2) => c2.day === day) ?? null }));
  const asking = settings?.on && (!todays || editing);

  return (
    <Page>
      <Back onPress={onBack} />
      <Label>{t("Daily check-in")}</Label>
      {!!error && <ErrorText>{error}</ErrorText>}
      {!settings && <Busy text={t("Loading…")} />}

      {settings && !settings.on && (
        <>
          <Title>{t("Daily check-in")}</Title>
          <Muted>{t("Four quick questions a day: how you feel, how you slept, how fresh you are and how your body feels. You see how you are doing over the weeks.")}</Muted>
          <Card onPress={() => setShare(!share)}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: c.green, backgroundColor: share ? c.green : "transparent" }} />
              <Text style={{ flex: 1, color: c.ink, fontSize: 14 }}>{t("My coach and the staff of my club may see my answers and my messages.")}</Text>
            </View>
          </Card>
          <Muted>{t("How you feel is personal health data. Only you see it, and your club's staff if you allow it. Scouts and other clubs never see it. Answers are deleted after 4 months, or at once when you switch it off.")}</Muted>
          <Button label={t("Switch on")} onPress={() => run(() => setWellness(true, share))} disabled={busy} />
        </>
      )}

      {asking && (
        <>
          <Title>{t("How are you today?")}</Title>
          {QUESTIONS.map((q) => (
            <Card key={q.key}>
              <Strong>{t(q.question)}</Strong>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {q.labels.map((label, index) => {
                  const value = index + 1;
                  const on = answers[q.key] === value;
                  return (
                    <Pressable
                      key={label}
                      onPress={() => setAnswers({ ...answers, [q.key]: value })}
                      accessibilityLabel={`${value}: ${t(label)}`}
                      style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: on ? c.green : c.line, backgroundColor: on ? c.green : c.card }}
                    >
                      <Text style={{ fontWeight: "900", fontSize: 16, color: on ? c.onGreen : c.ink }}>{value}</Text>
                      <Text numberOfLines={2} style={{ fontSize: 10, textAlign: "center", color: on ? c.onGreen : c.muted }}>{t(label)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          ))}
          {settings?.share ? (
            <Input
              placeholder={t("Anything you want to tell your coach? (optional)")}
              value={note}
              onChangeText={setNote}
              maxLength={280}
              multiline
            />
          ) : (
            <Muted>{t("Only you see these answers.")}</Muted>
          )}
          <Button label={t("Save")} onPress={save} disabled={busy} />
          {editing && <Button label={t("Cancel")} onPress={() => setEditing(false)} secondary />}
        </>
      )}

      {settings?.on && todays && !editing && (
        <>
          <Title>{t("Thanks. See you tomorrow.")}</Title>
          <Button
            label={t("Change today's answers")}
            onPress={() => {
              setAnswers({ mood: todays.mood, sleep: todays.sleep, energy: todays.energy, body: todays.body });
              setNote(todays.note ?? "");
              setEditing(true);
            }}
            secondary
          />
        </>
      )}

      {settings?.on && (
        <>
          <Card>
            <Label>{t("Your last 7 days")}</Label>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {week.map(({ day, check }) => {
                const avg = check ? (check.mood + check.sleep + check.energy + check.body) / 4 : 0;
                return (
                  <View key={day} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                    <View style={{ height: 46, width: "100%", justifyContent: "flex-end" }}>
                      <View style={{ height: check ? 6 + avg * 8 : 4, borderRadius: 4, backgroundColor: check ? c.green : c.line }} />
                    </View>
                    <Text style={{ fontSize: 11, color: c.muted }}>{new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { weekday: "narrow" })}</Text>
                  </View>
                );
              })}
            </View>
          </Card>
          <Card>
            <Label>{t("Who sees this?")}</Label>
            <Pressable onPress={() => run(() => setWellness(true, !settings.share))} disabled={busy} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: c.green, backgroundColor: settings.share ? c.green : "transparent" }} />
              <Text style={{ flex: 1, color: c.ink, fontSize: 14 }}>{t("My coach and the staff of my club may see my answers and my messages.")}</Text>
            </Pressable>
            <Muted>{t("Scouts and other clubs never see it.")}</Muted>
            <Pressable onPress={switchOff} style={{ paddingTop: 6 }}>
              <Text style={{ color: c.error, fontWeight: "700" }}>{t("Switch off and delete my answers")}</Text>
            </Pressable>
          </Card>
        </>
      )}
    </Page>
  );
}
