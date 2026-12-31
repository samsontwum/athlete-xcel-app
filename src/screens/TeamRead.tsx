import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { scanVests, VestConnection, type FoundVest } from "../vest";
import type { VestFile } from "../protocol";
import { sessionStart, toVestSessionJson } from "../exportSession";
import { durationSeconds, sessionKey, SHORT_SECONDS } from "../hiddenSessions";
import { loadUploaded, markUploaded } from "../uploaded";
import { uploadSession } from "../upload";
import { ReadFlow, ScanPulse } from "../anim";
import { MatchQuestions, type MatchAnswers } from "../matchForm";
import { NO_MATCH_DETAILS } from "../shared/matchDetails";
import { loadAllFields, fieldOf, type Field } from "../fields";
import { isOtherTeamsVest, playerOfVest, type Team, type TeamPlayer } from "../team";
import { useTheme } from "../theme";
import { Back, Busy, Button, Card, Choice, ErrorText, Label, Muted, Page, Section, Strong, Title } from "../ui";
import { t } from "../i18n";

/*
 * Trainer mode, part 2: read every linked vest after the session, one
 * after the other, and upload each new recording to the player who wears
 * that vest. Recordings shorter than a minute, still running, or already
 * uploaded from this phone are skipped. Nothing on the vests is changed.
 */
type When = "today" | "week";
type Row = {
  vest: FoundVest;
  player: TeamPlayer;
  state: "waiting" | "connecting" | "downloading" | "uploading" | "done" | "nothing" | "recording" | "error";
  uploaded: number;
  skipped: number;
  progress: number;
  /** Positions in the recording being read (for the progress bar). */
  total: number;
  message: string;
};

const inWindow = (file: VestFile, when: When) => {
  const start = sessionStart(file);
  if (!start) return false;
  if (when === "today") return start.toDateString() === new Date().toDateString();
  return Date.now() - start.getTime() < 7 * 24 * 3600 * 1000;
};

export default function TeamRead({ team, onBack, onUploaded }: { team: Team; onBack: () => void; onUploaded: () => void }) {
  const { c } = useTheme();
  const [type, setType] = useState<"training" | "match">("training");
  const [when, setWhen] = useState<When>("today");
  // A match: the opponent and result, the same for every player.
  const [answers, setAnswers] = useState<MatchAnswers>({ opponent: null, details: NO_MATCH_DETAILS });
  const [phase, setPhase] = useState<"setup" | "scanning" | "found" | "reading" | "done">("setup");
  const [rows, setRows] = useState<Row[]>([]);
  const [unlinked, setUnlinked] = useState(0);
  const [seen, setSeen] = useState(0);
  const [error, setError] = useState("");
  const stop = useRef(false);

  useEffect(
    () => () => {
      stop.current = true;
      deactivateKeepAwake();
    },
    []
  );

  const update = (index: number, patch: Partial<Row>) => setRows((list) => list.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  async function scan() {
    setError("");
    setRows([]);
    setUnlinked(0);
    setSeen(0);
    setPhase("scanning");
    const found: FoundVest[] = [];
    try {
      await scanVests((vest) => {
        if (!found.some((item) => item.id === vest.id)) found.push(vest);
        setSeen(found.length);
      });
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
      setPhase("setup");
      return;
    }
    const linked = found
      .map((vest) => ({ vest, player: playerOfVest(team, vest.name) }))
      .filter((item): item is { vest: FoundVest; player: TeamPlayer } => item.player !== null)
      .sort((a, b) => a.player.name.localeCompare(b.player.name));
    setUnlinked(found.filter((vest) => !isOtherTeamsVest(team, vest.name)).length - linked.length);
    setRows(linked.map(({ vest, player }) => ({ vest, player, state: "waiting", uploaded: 0, skipped: 0, progress: 0, total: 0, message: "" })));
    setPhase("found");
  }

  async function readAll() {
    stop.current = false;
    setPhase("reading");
    await activateKeepAwakeAsync().catch(() => undefined);
    const fields: Field[] = await loadAllFields();
    let anyUploaded = false;
    for (let index = 0; index < rows.length; index++) {
      if (stop.current) break;
      const { vest, player } = rows[index];
      const connection = new VestConnection(vest.id, vest.name);
      update(index, { state: "connecting" });
      try {
        await connection.connect();
        const done = await loadUploaded();
        const files = (await connection.files()).filter((file) => file.length > 0 && inWindow(file, when));
        const running = files.some((file) => file.state === "recording");
        const todo = files.filter((file) => file.state !== "recording" && durationSeconds(file) >= SHORT_SECONDS && !done.has(sessionKey(vest.id, file)));
        let uploaded = 0;
        let skipped = files.length - todo.length;
        for (const file of todo) {
          if (stop.current) break;
          update(index, { state: "downloading", progress: 0, total: file.length });
          const points = await connection.download(file, (count) => update(index, { progress: count }));
          if (!points.length || points[points.length - 1].ms < 60000) {
            skipped++;
            continue;
          }
          update(index, { state: "uploading" });
          const field = fieldOf(fields, points);
          // Same file content as when the player uploads it himself, so the platform can spot a recording uploaded twice.
          const json = toVestSessionJson(file, points, vest.name, "ATHLETE-XCEL app", field ? { name: field.name, corners: field.corners } : null);
          const result = await uploadSession(json, type, player.id, type === "match" ? answers : undefined);
          if (!result.ok) throw new Error(result.error === "signin" ? t("Please sign in again.") : result.error);
          await markUploaded(sessionKey(vest.id, file));
          uploaded++;
          anyUploaded = true;
        }
        update(index, {
          state: uploaded > 0 ? "done" : running ? "recording" : "nothing",
          uploaded,
          skipped,
          message: running ? t("Still recording: stop it with a short press, then read again.") : "",
        });
      } catch (e) {
        update(index, { state: "error", message: t(e instanceof Error ? e.message : String(e)) });
      } finally {
        await connection.disconnect();
      }
    }
    deactivateKeepAwake();
    if (anyUploaded) onUploaded();
    setPhase("done");
  }

  const total = rows.reduce((sum, row) => sum + row.uploaded, 0);
  const reading = rows.find((row) => row.state === "downloading") ?? null;

  return (
    <Page>
      <Back
        onPress={() => {
          stop.current = true;
          onBack();
        }}
      />
      <Title>{t("Read all vests")}</Title>
      <Muted>
        {t("The app reads the linked vests one after the other and uploads each new recording to the player who wears that vest. Keep the phone near the vests and the app open.")}
      </Muted>

      <Card>
        <Label>{t("Type")}</Label>
        <Choice
          options={[
            { value: "training", label: t("Training") },
            { value: "match", label: t("Match") },
          ]}
          value={type}
          onChange={setType}
        />
        <Label>{t("Recordings")}</Label>
        <Choice
          options={[
            { value: "today", label: t("Today") },
            { value: "week", label: t("Last 7 days") },
          ]}
          value={when}
          onChange={setWhen}
        />
        <Muted>{t("The field is chosen by itself: the nearest of your fields, if there is one within 250 m.")}</Muted>
      </Card>

      {type === "match" && (
        <Card>
          <Strong>{t("About the match")}</Strong>
          <Muted>{t("Optional, and the same for every player. Each player can add his position and his own mark later.")}</Muted>
          <MatchQuestions value={answers} onChange={setAnswers} ownMatch={false} askPosition={false} />
        </Card>
      )}

      {!!error && <ErrorText>{error}</ErrorText>}
      {(phase === "setup" || phase === "done") && <Button label={phase === "done" ? t("Search again") : t("Search for the vests")} onPress={scan} secondary={phase === "done"} />}
      {phase === "scanning" && <ScanPulse count={seen} />}

      {phase !== "setup" && phase !== "scanning" && (
        <>
          <Section>{t("{count} vests found", { count: rows.length })}</Section>
          {unlinked > 0 && <Muted>{t("{count} vests are not linked to a player and are left out. Link them first: tap them in the Vest tab.", { count: unlinked })}</Muted>}
          {rows.length === 0 && <Muted>{t("No linked vests nearby. Turn them on and close other apps that use them.")}</Muted>}
          {rows.length > 0 && (
            <Card style={{ padding: 0, gap: 0 }}>
              {rows.map((row, index) => (
                <View key={row.vest.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{row.player.name}</Text>
                    <Text style={{ fontSize: 12, color: row.state === "error" ? c.error : c.muted }}>{rowText(row)}</Text>
                  </View>
                  <StateMark state={row.state} />
                </View>
              ))}
            </Card>
          )}
          {phase === "reading" && reading && (
            <ReadFlow title={reading.player.name} count={reading.progress} total={reading.total > 0 ? reading.total : null} />
          )}
          {phase === "found" && rows.length > 0 && <Button label={t("Read all and upload")} onPress={readAll} />}
          {phase === "reading" && (
            <Pressable onPress={() => (stop.current = true)} style={{ paddingVertical: 8 }}>
              <Muted center>{t("Stop after this vest")}</Muted>
            </Pressable>
          )}
          {phase === "done" && (
            <Card>
              <Strong color={c.green}>{total === 1 ? t("1 recording uploaded.") : t("{count} recordings uploaded.", { count: total })}</Strong>
              <Muted>{t("Each player finds his session on the platform; you see them under your club's players.")}</Muted>
            </Card>
          )}
        </>
      )}
    </Page>
  );
}

function rowText(row: Row) {
  switch (row.state) {
    case "waiting":
      return `${row.vest.name} · ${t("Waiting")}`;
    case "connecting":
      return t("Connecting…");
    case "downloading":
      return `${t("Downloading…")} ${t("{count} positions", { count: row.progress })}`;
    case "uploading":
      return t("Uploading…");
    case "done":
      return row.uploaded === 1 ? t("1 recording uploaded") : t("{count} recordings uploaded", { count: row.uploaded });
    case "recording":
      return row.message;
    case "nothing":
      return t("Nothing new to upload");
    default:
      return row.message;
  }
}

function StateMark({ state }: { state: Row["state"] }) {
  const { c } = useTheme();
  if (state === "connecting" || state === "downloading" || state === "uploading") return <Busy text="" />;
  const mark = state === "done" ? "✓" : state === "error" ? "!" : state === "recording" ? "●" : state === "nothing" ? "–" : "";
  const color = state === "done" ? c.green : state === "error" || state === "recording" ? c.error : c.muted;
  return <Text style={{ fontSize: 18, fontWeight: "900", color, width: 20, textAlign: "center" }}>{mark}</Text>;
}
