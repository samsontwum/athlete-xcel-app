import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, Text, TextInput, View } from "react-native";
import { useTheme } from "../../theme";
import { Back, Button, Card, Label, Muted, Page, Stat, Title } from "../../ui";
import { t } from "../../i18n";
import { SITE_URL } from "../../supabase";
import { isUnder13, removeDecision, saveDecision, type Decision, type ScoutPlayer } from "../../scout";
import { Avatar } from "../team/common";
import { playerMeta } from "./parts";

/*
 * A player at a glance, for at the pitch: the numbers that count, how
 * many matches a club confirmed, the decision and a note. The full report
 * (tabs, videos, printing) opens on the website.
 */

const DECISIONS: { value: Decision; label: string }[] = [
  { value: "shortlist", label: "Shortlist" },
  { value: "monitor", label: "Watch" },
  { value: "pass", label: "Pass" },
];

const one = (value: number) => value.toFixed(1).replace(".", ",");

export default function PlayerCard({
  player,
  userId,
  onBack,
  onSaved,
}: {
  player: ScoutPlayer;
  userId: string;
  onBack: () => void;
  onSaved: (decision: Decision | null, notes: string) => void;
}) {
  const { c } = useTheme();
  const [decision, setDecision] = useState<Decision | null>(player.decision);
  const [notes, setNotes] = useState(player.notes);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const young = isUnder13(player);
  const stats = player.positionStats;
  const changed = decision !== player.decision || notes.trim() !== player.notes;

  useEffect(() => setMessage(""), [decision, notes]);

  async function save() {
    if (!decision) return;
    setBusy(true);
    const ok = await saveDecision(userId, player.profile.id, decision, notes);
    setBusy(false);
    if (ok) {
      onSaved(decision, notes.trim());
      setMessage(t("Saved"));
    } else setMessage(t("Could not save. Check your internet connection."));
  }

  function remove() {
    Alert.alert(t("Remove from my list?"), t("Your decision and notes for this player are deleted."), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Remove"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          const ok = await removeDecision(userId, player.profile.id);
          setBusy(false);
          if (ok) {
            setDecision(null);
            setNotes("");
            onSaved(null, "");
          } else setMessage(t("Could not save. Check your internet connection."));
        },
      },
    ]);
  }

  return (
    <Page>
      <Back onPress={onBack} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Avatar name={player.profile.full_name} size={56} />
        <View style={{ flex: 1 }}>
          <Title>{player.profile.full_name ?? t("Unnamed player")}</Title>
          <Text style={{ fontSize: 13, color: c.muted }}>{playerMeta(player)}</Text>
        </View>
      </View>

      <Text style={{ alignSelf: "flex-start", fontSize: 12, fontWeight: "800", color: c.green, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: "hidden" }}>
        {player.matches.length === 0
          ? t("No matches yet")
          : t("{confirmed} of {total} matches confirmed by the club", { confirmed: player.confirmed, total: player.matches.length })}
      </Text>

      {young ? (
        <Card>
          <Muted>{t("Players under 13 are never ranked or compared. Open the full report on the website for the details.")}</Muted>
        </Card>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Stat label={t("Score")} value={player.scouting.matches ? String(player.scouting.performanceScore) : "–"} />
          <Stat label={t("Top speed")} value={stats.topSpeed ? one(stats.topSpeed) : "–"} unit="km/h" />
          <Stat label={t("Sprint per 90 min")} value={stats.sprintDistance ? String(Math.round(stats.sprintDistance * 1000)) : "–"} unit="m" />
          <Stat label={t("Distance per 90 min")} value={stats.distance ? one(stats.distance) : "–"} unit="km" />
        </View>
      )}

      {!young && player.scouting.strengths.length > 0 && (
        <Card>
          <Label>{t("Strengths")}</Label>
          {player.scouting.strengths.slice(0, 3).map((line) => (
            <Text key={line} style={{ fontSize: 14, color: c.ink }}>
              • {line}
            </Text>
          ))}
          {player.scouting.watchPoints.length > 0 && <Label>{t("To watch")}</Label>}
          {player.scouting.watchPoints.slice(0, 2).map((line) => (
            <Text key={line} style={{ fontSize: 14, color: c.ink }}>
              • {line}
            </Text>
          ))}
        </Card>
      )}

      <Card>
        <Label>{t("Your decision")}</Label>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {DECISIONS.map((item) => {
            const on = decision === item.value;
            return (
              <Pressable
                key={item.value}
                onPress={() => setDecision(item.value)}
                accessibilityState={{ selected: on }}
                style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: c.green, backgroundColor: on ? c.green : "transparent" }}
              >
                <Text style={{ color: on ? c.onGreen : c.green, fontWeight: "800", fontSize: 14 }}>{t(item.label)}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder={t("Your note, for example what you saw at the pitch")}
          placeholderTextColor={c.muted}
          multiline
          maxLength={1000}
          style={{ minHeight: 84, borderWidth: 1, borderColor: c.line, borderRadius: 14, padding: 12, fontSize: 15, color: c.ink, textAlignVertical: "top" }}
        />
        <Button label={busy ? t("Saving…") : t("Save")} onPress={save} disabled={busy || !decision || !changed} />
        {!!message && <Muted>{message}</Muted>}
        {player.decision && (
          <Pressable onPress={remove} disabled={busy} style={{ alignSelf: "center", padding: 6 }}>
            <Text style={{ color: c.muted, fontWeight: "700" }}>{t("Remove from my list")}</Text>
          </Pressable>
        )}
      </Card>

      <Button
        label={t("Open the full report")}
        onPress={() => Linking.openURL(`${SITE_URL}/scout-report?player=${encodeURIComponent(player.profile.id)}`)}
        secondary
      />
    </Page>
  );
}
