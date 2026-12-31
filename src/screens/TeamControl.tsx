import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { scanVests, VestConnection, type FoundVest } from "../vest";
import { isOtherTeamsVest, playerOfVest, type Team } from "../team";
import { useTheme } from "../theme";
import { Back, Busy, Button, Card, Muted, Page, Strong, Title } from "../ui";
import { ScanPulse } from "../anim";
import { t } from "../i18n";

/*
 * Trainer mode: start or stop the recording on every vest of the team in
 * one go. The players switch their vests on and wait for blue (GPS); the
 * coach presses once. Vests without GPS are not started (a recording that
 * starts on yellow cannot be used). Nothing else on the vests changes.
 */
export type ControlMode = "start" | "stop";

type Row = {
  vest: FoundVest;
  name: string;
  linked: boolean;
  state: "waiting" | "busy" | "done" | "already" | "nogps" | "error";
  battery: number | null;
  message: string;
};

/* At most this many vests are handled at the same time. */
const PARALLEL = 3;

export default function TeamControl({ team, mode, onBack }: { team: Team; mode: ControlMode; onBack: () => void }) {
  const { c } = useTheme();
  const [phase, setPhase] = useState<"scanning" | "found" | "running" | "done">("scanning");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [seen, setSeen] = useState(0);
  const stopped = useRef(false);
  const start = mode === "start";

  const update = (id: string, patch: Partial<Row>) => setRows((list) => list.map((row) => (row.vest.id === id ? { ...row, ...patch } : row)));

  async function scan() {
    setError("");
    setRows([]);
    setPhase("scanning");
    setSeen(0);
    const found: FoundVest[] = [];
    try {
      await scanVests((vest) => {
        if (!found.some((item) => item.id === vest.id)) found.push(vest);
        setSeen(found.length);
      });
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
    }
    setRows(
      found
        // Two teams on the field next to each other: never touch the vests of the other team.
        .filter((vest) => !isOtherTeamsVest(team, vest.name))
        .map((vest) => {
          const player = playerOfVest(team, vest.name);
          return { vest, name: player?.name ?? vest.name, linked: !!player, state: "waiting" as const, battery: null, message: "" };
        })
        .sort((a, b) => Number(b.linked) - Number(a.linked) || a.name.localeCompare(b.name))
    );
    setPhase("found");
  }

  useEffect(() => {
    scan();
    return () => {
      stopped.current = true;
      deactivateKeepAwake();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handle(row: Row) {
    const connection = new VestConnection(row.vest.id, row.vest.name);
    update(row.vest.id, { state: "busy" });
    try {
      await connection.connect();
      const status = await connection.status();
      const battery = status.batteryPercent;
      if (start) {
        if (status.recording) return update(row.vest.id, { state: "already", battery, message: t("Was already recording") });
        if (!status.hasGps) return update(row.vest.id, { state: "nogps", battery, message: t("No GPS yet (light still yellow): not started") });
        await connection.startRecording();
      } else {
        if (!status.recording) return update(row.vest.id, { state: "already", battery, message: t("Was not recording") });
        await connection.stopRecording();
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
      const after = await connection.status();
      const ok = start ? after.recording : !after.recording;
      update(row.vest.id, ok ? { state: "done", battery, message: start ? t("Recording") : t("Stopped") } : { state: "error", battery, message: t("The vest did not confirm. Try again.") });
    } catch (e) {
      update(row.vest.id, { state: "error", message: t(e instanceof Error ? e.message : String(e)) });
    } finally {
      await connection.disconnect();
    }
  }

  async function runAll(only?: Row[]) {
    stopped.current = false;
    setPhase("running");
    await activateKeepAwakeAsync().catch(() => undefined);
    const queue = [...(only ?? rows)];
    const worker = async () => {
      while (queue.length && !stopped.current) {
        const row = queue.shift();
        if (row) await handle(row);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
    deactivateKeepAwake();
    setPhase("done");
  }

  const done = rows.filter((row) => row.state === "done").length;
  const retry = rows.filter((row) => row.state === "error" || row.state === "nogps");

  return (
    <Page>
      <Back
        onPress={() => {
          stopped.current = true;
          onBack();
        }}
      />
      <Title>{start ? t("Start all vests") : t("Stop all vests")}</Title>
      <Muted>
        {start
          ? t("Let the players switch their vests on outside and wait until every light is blue. Then start them all with one press. Vests without GPS are not started.")
          : t("Stops the recording on every vest nearby. Then read them all to upload the sessions.")}
      </Muted>
      {!!error && <Text style={{ color: c.error }}>{error}</Text>}
      {phase === "scanning" && <ScanPulse count={seen} />}

      {phase !== "scanning" && (
        <>
          {rows.length === 0 ? (
            <Card style={{ borderRadius: 24 }}>
              <Muted>{t("No vests nearby. Switch them on, close other apps that use them and search again.")}</Muted>
            </Card>
          ) : (
            <View style={{ backgroundColor: c.card, borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: c.line }}>
              {rows.map((row, index) => (
                <View key={row.vest.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 11, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{row.name}</Text>
                    <Text style={{ fontSize: 12, color: row.state === "error" || row.state === "nogps" ? c.error : c.muted }}>
                      {[row.linked ? row.vest.name : t("Not linked yet"), row.battery !== null ? t("Battery {percent}%", { percent: row.battery }) : null, row.message || null]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  {row.state === "busy" ? (
                    <Busy text="" />
                  ) : (
                    <Text style={{ width: 22, textAlign: "center", fontSize: 18, fontWeight: "900", color: row.state === "done" ? c.green : row.state === "error" || row.state === "nogps" ? c.error : c.muted }}>
                      {row.state === "done" ? "✓" : row.state === "error" || row.state === "nogps" ? "!" : row.state === "already" ? "–" : ""}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          )}

          {phase === "found" && rows.length > 0 && (
            <Button label={start ? t("Start {count} vests", { count: rows.length }) : t("Stop {count} vests", { count: rows.length })} onPress={() => runAll()} />
          )}
          {phase === "running" && (
            <Pressable onPress={() => (stopped.current = true)} style={{ paddingVertical: 8 }}>
              <Muted center>{t("Stop after these vests")}</Muted>
            </Pressable>
          )}
          {phase === "done" && (
            <Card style={{ borderRadius: 24 }}>
              <Strong color={c.green}>
                {start ? t("{count} of {total} vests are recording.", { count: done + rows.filter((row) => row.state === "already").length, total: rows.length }) : t("{count} of {total} vests stopped.", { count: done + rows.filter((row) => row.state === "already").length, total: rows.length })}
              </Strong>
              {retry.length > 0 && <Button label={t("Try the {count} others again", { count: retry.length })} onPress={() => runAll(retry)} />}
            </Card>
          )}
          {(phase === "found" || phase === "done") && <Button label={t("Search again")} onPress={scan} secondary />}
        </>
      )}
    </Page>
  );
}
