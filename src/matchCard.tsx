import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { supabase } from "./supabase";
import { useTheme } from "./theme";
import { Button, Card, ErrorText, Label, Muted } from "./ui";
import { t } from "./i18n";
import { MatchQuestions, type MatchAnswers } from "./matchForm";
import { POSITION_LABELS, matchOutcome, readMatchRow, type MatchDetails } from "./shared/matchDetails";
import type { AnalysisRow } from "./sessionAnalysis";

/*
 * The match card on a session page: opponent, result, home or away and
 * position, and for the player himself his own mark and note. Can be
 * filled in or changed later, by the player (or the staff of his club,
 * without the mark).
 */

type Reflection = { rating: number | null; note: string | null };

export async function loadReflection(sessionId: number): Promise<Reflection | null> {
  // Only the player himself can read it (the database returns nothing to anyone else).
  const { data } = await supabase.from("match_reflections").select("rating, note").eq("session_id", sessionId).maybeSingle();
  return (data as Reflection | null) ?? null;
}

export default function MatchCard({ row, own, onSaved }: { row: AnalysisRow; own: boolean; onSaved: (row: AnalysisRow) => void }) {
  const { c } = useTheme();
  const [reflection, setReflection] = useState<Reflection | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MatchAnswers | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (own) loadReflection(row.id).then(setReflection);
  }, [own, row.id]);

  const details: MatchDetails = readMatchRow({ ...row, reflection });
  const outcome = matchOutcome(details.teamScore, details.opponentScore);
  const opponentClub = row.opponent_club_id && row.opponent
    ? { id: row.opponent_club_id, name: row.opponent, municipality: null, locality: null, stamnummer: null, status: "listed" as const, onPlatform: false }
    : null;

  function start() {
    setDraft({ opponent: opponentClub, details });
    setError("");
    setEditing(true);
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError("");
    const next = draft.details;
    const scores = next.teamScore !== null && next.opponentScore !== null;
    let failed: string | null = null;
    const opponentChanged = (draft.opponent?.id ?? null) !== (opponentClub?.id ?? null);
    if (opponentChanged) {
      const { error: opponentError } = await supabase.rpc("set_session_opponent", { sessions: [row.id], opponent_club: draft.opponent?.id ?? null, opponent_name: null });
      if (opponentError) failed = opponentError.message;
    }
    if (!failed) {
      const { error: detailsError } = await supabase.rpc("set_match_details", {
        match_id: row.id,
        team_score: scores ? next.teamScore : null,
        opponent_score: scores ? next.opponentScore : null,
        venue: next.venue,
        played_position: next.position,
      });
      if (detailsError) failed = detailsError.message;
    }
    if (!failed && own) {
      const { error: reflectionError } = await supabase.rpc("save_match_reflection", { match_id: row.id, rating: next.rating, note: next.note });
      if (reflectionError) failed = reflectionError.message;
      else setReflection(next.rating !== null || next.note ? { rating: next.rating, note: next.note } : null);
    }
    setBusy(false);
    if (failed) {
      setError(t(failed));
      return;
    }
    setEditing(false);
    onSaved({
      ...row,
      opponent: opponentChanged ? (draft.opponent?.name ?? null) : row.opponent,
      opponent_club_id: opponentChanged ? (draft.opponent?.id ?? null) : row.opponent_club_id,
      team_score: scores ? next.teamScore : null,
      opponent_score: scores ? next.opponentScore : null,
      venue: next.venue,
      played_position: next.position,
    });
  }

  if (editing && draft) {
    return (
      <Card>
        <Label>{t("About the match")}</Label>
        <MatchQuestions value={draft} onChange={setDraft} ownMatch={own} />
        {!!error && <ErrorText>{error}</ErrorText>}
        <Button label={busy ? t("Saving…") : t("Save")} onPress={save} disabled={busy} />
        <Button label={t("Cancel")} onPress={() => setEditing(false)} secondary />
      </Card>
    );
  }

  const facts = [
    details.venue ? t(details.venue === "home" ? "At home" : "Away") : null,
    details.position ? t(POSITION_LABELS[details.position]) : null,
  ].filter(Boolean);
  const empty = !row.opponent && !outcome && facts.length === 0 && !reflection;

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Label>{t("About the match")}</Label>
        <Pressable onPress={start} hitSlop={8} style={{ marginLeft: "auto" }}>
          <Text style={{ color: c.green, fontWeight: "800" }}>{empty ? t("Fill in") : t("Change")}</Text>
        </Pressable>
      </View>
      {empty ? (
        <Muted>{t("Add the opponent, the result and your position.")}</Muted>
      ) : (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {outcome && (
              <View style={{ backgroundColor: outcome === "win" ? c.green : outcome === "loss" ? c.error : c.muted, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ color: "#ffffff", fontWeight: "900", fontSize: 20 }}>
                  {details.teamScore}–{details.opponentScore}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "800", color: c.ink }} numberOfLines={2}>
                {row.opponent ? t("against {opponent}", { opponent: row.opponent }) : t("Opponent not filled in")}
              </Text>
              {facts.length > 0 && <Muted>{facts.join(" · ")}</Muted>}
            </View>
          </View>
          {own && reflection && (
            <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10, marginTop: 4, gap: 4 }}>
              {reflection.rating !== null && (
                <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{t("Your mark {mark}/10", { mark: reflection.rating })}</Text>
              )}
              {!!reflection.note && <Text style={{ fontSize: 14, color: c.ink }}>{reflection.note}</Text>}
              <Muted>{t("Only you see this.")}</Muted>
            </View>
          )}
        </>
      )}
    </Card>
  );
}
