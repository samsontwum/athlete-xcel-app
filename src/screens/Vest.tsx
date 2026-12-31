import { useEffect, useState } from "react";
import { Alert, Animated, Pressable, Text, View } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import { scanVests, VestConnection, type FoundVest } from "../vest";
import { metresBetween, type TrackPoint, type VestFile, type VestStatus } from "../protocol";
import { sessionDateTime, toVestSessionJson } from "../exportSession";
import { loadBattery, saveBattery, saveMyVest, type BatteryReading, type MyVest } from "../myVest";
import { uploadSession } from "../upload";
import { ReadFlow, ScanPulse, UploadRing } from "../anim";
import FileUpload, { OtherVestCard } from "./FileUpload";
import { MatchQuestions, type MatchAnswers } from "../matchForm";
import { NO_MATCH_DETAILS } from "../shared/matchDetails";
import { plannedMatchAnswers } from "../matchDay";
import { loadAllFields, fieldOf, type Field } from "../fields";
import { durationSeconds, loadHidden, saveHidden, sessionKey, SHORT_SECONDS } from "../hiddenSessions";
import { isOtherTeamsVest, linkVest, playerOfVest, withLink, type Team } from "../team";
import { loadUploaded, markUploaded } from "../uploaded";
import TeamRead from "./TeamRead";
import TeamControl, { type ControlMode } from "./TeamControl";
import { useTheme } from "../theme";
import { Back, Busy, Button, Card, Choice, ErrorText, Input, Label, Muted, Page, Section, Strong, Title } from "../ui";
import { t } from "../i18n";

/*
 * The vest: find it, read the sessions on it, download one and upload it
 * to the platform. Only reads: nothing on the vest is changed or deleted.
 */
export default function Vest({
  myVest,
  onMyVest,
  onUploaded,
  openMine,
  canUpload,
  team,
  onTeam,
  teamStart,
}: {
  myVest: MyVest | null;
  onMyVest: (vest: MyVest | null) => void;
  onUploaded: () => void;
  /** Open "my vest" straight away (from the Home screen). */
  openMine: number;
  /** Only a player account uploads its own sessions; trainers get their own mode later. */
  canUpload: boolean;
  /** Trainer mode: the coach's club, players and vest links; null for a player. */
  team: Team | null;
  onTeam: (team: Team) => void;
  /** Trainer mode: open straight on reading, starting or stopping all vests (from the + menu). */
  teamStart?: { mode: "read" | ControlMode; n: number } | null;
}) {
  const [reading, setReading] = useState<FoundVest | null>(null);
  // A GPS file of another vest, picked on the phone.
  const [gpsFile, setGpsFile] = useState<{ uri: string; name: string; size: number | null } | null>(null);
  const [teamRead, setTeamRead] = useState(teamStart?.mode === "read");
  const [control, setControl] = useState<ControlMode | null>(teamStart && teamStart.mode !== "read" ? teamStart.mode : null);

  useEffect(() => {
    if (openMine && myVest) setReading({ id: myVest.id, name: myVest.code, rssi: 0 });
  }, [openMine, myVest]);

  if (reading)
    return (
      <Reader
        key={reading.id}
        found={reading}
        myVest={myVest}
        onMyVest={onMyVest}
        onUploaded={onUploaded}
        onBack={() => setReading(null)}
        canUpload={canUpload}
        team={team}
        onTeam={onTeam}
      />
    );
  if (gpsFile) return <FileUpload file={gpsFile} onBack={() => setGpsFile(null)} onUploaded={onUploaded} />;
  if (team && control) return <TeamControl team={team} mode={control} onBack={() => setControl(null)} />;
  if (team && teamRead) return <TeamRead team={team} onBack={() => setTeamRead(false)} onUploaded={onUploaded} />;
  return (
    <Search
      myVest={myVest}
      onPick={setReading}
      team={team}
      onTeamRead={() => setTeamRead(true)}
      onControl={setControl}
      onFile={canUpload && !team ? setGpsFile : null}
    />
  );
}

function Search({
  myVest,
  onPick,
  team,
  onTeamRead,
  onControl,
  onFile,
}: {
  myVest: MyVest | null;
  onPick: (vest: FoundVest) => void;
  team: Team | null;
  onTeamRead: () => void;
  onControl: (mode: ControlMode) => void;
  /** A player with a vest of another brand uploads its GPS file. */
  onFile: ((file: { uri: string; name: string; size: number | null }) => void) | null;
}) {
  const { dark } = useTheme();
  const [vests, setVests] = useState<FoundVest[]>([]);
  const [battery, setBattery] = useState<BatteryReading | null>(null);

  useEffect(() => {
    if (myVest) loadBattery(myVest.id).then(setBattery);
  }, [myVest]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");

  async function scan() {
    setError("");
    setVests([]);
    setScanning(true);
    try {
      await scanVests((found) => setVests((list) => (list.some((v) => v.id === found.id) ? list : [...list, found])));
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
    } finally {
      setScanning(false);
    }
  }

  return (
    <Page>
      <Title>{t("Vest")}</Title>
      {team && (
        <Card>
          <Label>{t("Trainer mode")}</Label>
          <Strong>{team.clubName || t("Your club")}</Strong>
          <Muted>
            {t("{linked} of {players} players have a vest.", {
              linked: new Set(Object.values(team.vests).filter((id) => team.players.some((player) => player.id === id))).size,
              players: team.players.length,
            })}
          </Muted>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label={t("Start all")} onPress={() => onControl("start")} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t("Stop all")} onPress={() => onControl("stop")} secondary />
            </View>
          </View>
          <Button label={t("Read all vests")} onPress={onTeamRead} />
          <Muted>{t("After the session: every linked vest, one after the other, straight to the right player.")}</Muted>
        </Card>
      )}
      {myVest && !team && (
        <Card onPress={() => onPick({ id: myVest.id, name: myVest.code, rssi: 0 })} style={{ borderRadius: 24, borderWidth: 0, backgroundColor: dark ? "#1f3a2b" : "#d8f5e3", padding: 18 }}>
          <Label>{t("My vest")}</Label>
          <Strong>{myVest.nickname || myVest.code}</Strong>
          <Muted>
            {[myVest.nickname ? myVest.code : null, battery ? t("Battery {percent}%", { percent: battery.percent }) : null, t("Tap to read it.")].filter(Boolean).join(" · ")}
          </Muted>
        </Card>
      )}
      <Button label={scanning ? t("Searching…") : t("Search for vests")} onPress={scan} disabled={scanning} secondary={!!myVest} />
      {scanning && <ScanPulse count={vests.length} />}
      <Muted>{t("Turn the vest on and close other apps that use it.")}</Muted>
      {!!error && <ErrorText>{error}</ErrorText>}
      {[...vests]
        .sort((a, b) => b.rssi - a.rssi)
        .map((found) => (
          <Card key={found.id} onPress={() => onPick(found)}>
            <Strong>
              {team ? (playerOfVest(team, found.name)?.name ?? (isOtherTeamsVest(team, found.name) ? t("Another team") : t("Not linked yet"))) : myVest?.id === found.id && myVest.nickname ? myVest.nickname : found.name}
            </Strong>
            <Muted>
              {found.name} · {t("Signal {rssi} dBm", { rssi: found.rssi })}
            </Muted>
          </Card>
        ))}
      {onFile && <OtherVestCard onPicked={onFile} />}
      {team ? <TeamGuide /> : <Guide hasVest={!!myVest} />}
    </Page>
  );
}

/* How it works, from linking the vest to the analysis, and what to do when something does not work. */
const STEPS = [
  { title: "Link your vest", text: "Turn your vest on and tap \"Search for vests\". Choose your vest (its code starts with $ATP), give it a name and tap \"Make this my vest\". From then on the app finds it by itself." },
  { title: "Mark your field once", text: "Profile, My fields: mark the four corners of the pitch where you play. With a field the platform draws the heat map and the replay. The app picks the nearest field by itself." },
  { title: "Record", text: "Go outside with the vest and wait until the light turns from yellow to blue: then it has GPS. Start with a short press on the button of the vest, or in the app: My vest, \"Start recording\". The blue light blinks while it records. After the training, press the button once again (holding it switches the vest off), or stop it in the app." },
  { title: "Read the session", text: "Open My vest and tap the recording in the list. Keep your phone close to the vest and keep the app open until the download is done." },
  { title: "Upload", text: "Choose match or training, check the field and tap \"Upload to ATHLETE-XCEL\". The platform works out your numbers; you find the analysis in Statistics." },
];

const PROBLEMS = [
  { q: "The vest is not found", a: "Check that the vest is on and that Bluetooth is on on your phone. Close other apps that use the vest: a vest talks to one app at a time. Then come closer and search again." },
  { q: "The vest has no GPS", a: "Stay outside, away from high buildings and trees, and wait a few minutes. Start the recording only once the light is blue: a recording started on yellow cannot be used." },
  { q: "My recording is not in the list", a: "Recordings shorter than a minute and recordings you removed are hidden. Tap the line under the list to show them." },
  { q: "The upload does not work", a: "You need internet and a player account. Try again later: the recording stays on the vest. The vest keeps 15 recordings; the 16th erases the oldest, so do not wait too long." },
];

/* The lights of the vest, as on the vest card of the website (guide/vest). */
const LIGHTS = [
  { color: "#f2c230", blink: false, name: "Yellow", means: "No GPS yet. It can record, but that recording cannot be exported.", todo: "Wait outside, away from buildings, until it turns blue." },
  { color: "#2a78d6", blink: false, name: "Blue", means: "GPS ready.", todo: "Press the button once to start." },
  { color: "#2a78d6", blink: true, name: "Blue, blinking", means: "Recording.", todo: "Play. At the end, press once to stop." },
  { color: "#d64545", blink: false, name: "Red", means: "Battery low.", todo: "Charge it before the next session." },
];

function Light({ color, blink }: { color: string; blink: boolean }) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!blink) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.15, duration: 450, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 450, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [blink, opacity]);
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "#1d1d1b", alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: color, opacity }} />
    </View>
  );
}

function Guide({ hasVest, lightsOnly }: { hasVest: boolean; lightsOnly?: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {!lightsOnly && <Section>{t("How it works")}</Section>}
      {!lightsOnly && (
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {STEPS.map((step, index) => {
          const done = index === 0 && hasVest;
          return (
            <View key={step.title} style={{ flexDirection: "row", gap: 12, paddingVertical: 10, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: done ? c.green : "transparent", borderWidth: 1.5, borderColor: c.green, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 13, fontWeight: "900", color: done ? c.onGreen : c.green }}>{done ? "✓" : index + 1}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{t(step.title)}</Text>
                <Muted>{t(step.text)}</Muted>
              </View>
            </View>
          );
        })}
      </Card>
      )}

      <Section>{t("The lights")}</Section>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {LIGHTS.map((light, index) => (
          <View key={light.name} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
            <Light color={light.color} blink={light.blink} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>
                {t(light.name)} <Text style={{ fontWeight: "600", color: c.muted }}>· {t(light.means)}</Text>
              </Text>
              <Muted>{t(light.todo)}</Muted>
            </View>
          </View>
        ))}
      </Card>

      <Section>{t("Something not working?")}</Section>
      <Card style={{ gap: 0, paddingVertical: 2 }}>
        {PROBLEMS.map((item, index) => (
          <View key={item.q} style={{ borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
            <Pressable onPress={() => setOpen(open === index ? null : index)} style={{ flexDirection: "row", gap: 10, paddingVertical: 12 }}>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: c.ink }}>{t(item.q)}</Text>
              <Text style={{ fontSize: 18, color: c.muted }}>{open === index ? "−" : "+"}</Text>
            </Pressable>
            {open === index && (
              <View style={{ paddingBottom: 12 }}>
                <Muted>{t(item.a)}</Muted>
              </View>
            )}
          </View>
        ))}
      </Card>
      <Muted>{t("The app only reads the vest: nothing on it is changed or deleted.")}</Muted>
    </>
  );
}

/* Trainer mode: which player wears this vest. Saved for the club, also on the website. */
function PlayerCard({ team, vestName, onTeam }: { team: Team; vestName: string; onTeam: (team: Team) => void }) {
  const { c } = useTheme();
  const player = playerOfVest(team, vestName);
  const [choosing, setChoosing] = useState(!player);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(playerId: string | null) {
    setBusy(true);
    setError("");
    try {
      await linkVest(team, vestName, playerId);
      onTeam(withLink(team, vestName, playerId));
      setChoosing(false);
    } catch {
      setError(t("Saving did not work. Try again."));
    } finally {
      setBusy(false);
    }
  }

  if (isOtherTeamsVest(team, vestName))
    return (
      <Card>
        <Label>{t("Player")}</Label>
        <Muted>{t("This vest belongs to another team of your club. Ask the club to free it first.")}</Muted>
      </Card>
    );

  return (
    <Card>
      <Label>{t("Player")}</Label>
      {player && !choosing ? (
        <>
          <Strong>{player.name}</Strong>
          <Muted>{t("This vest is linked to {name}. Sessions you upload go to this player.", { name: player.name })}</Muted>
          <Pressable onPress={() => setChoosing(true)} style={{ paddingVertical: 4 }}>
            <Text style={{ color: c.green, fontWeight: "800" }}>{t("Change player")}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Muted>{t("Who wears this vest? Choose once; the club remembers it, also on the website.")}</Muted>
          {team.players.length === 0 && <Muted>{t("No players in your club yet. Invite them on the website.")}</Muted>}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {team.players.map((item) => {
              const on = item.id === player?.id;
              const elsewhere = Object.entries(team.vests).some(([label, id]) => id === item.id && !on && label);
              return (
                <Pressable
                  key={item.id}
                  disabled={busy}
                  onPress={() => choose(item.id)}
                  style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: on ? c.green : c.line, backgroundColor: on ? c.green : "transparent", opacity: busy ? 0.5 : 1 }}
                >
                  <Text style={{ color: on ? c.onGreen : elsewhere ? c.muted : c.ink, fontWeight: "700", fontSize: 13 }}>{item.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Muted>{t("Grey names already wear another vest; choosing them moves them to this one.")}</Muted>
          {player && (
            <View style={{ flexDirection: "row", gap: 18 }}>
              <Pressable onPress={() => setChoosing(false)} style={{ paddingVertical: 4 }}>
                <Text style={{ color: c.muted, fontWeight: "700" }}>{t("Cancel")}</Text>
              </Pressable>
              <Pressable onPress={() => choose(null)} disabled={busy} style={{ paddingVertical: 4 }}>
                <Text style={{ color: c.error, fontWeight: "700" }}>{t("Unlink")}</Text>
              </Pressable>
            </View>
          )}
        </>
      )}
      {!!error && <ErrorText>{error}</ErrorText>}
    </Card>
  );
}

/* Trainer mode: how to read the vests of the team. */
const TEAM_STEPS = [
  { title: "Link each vest once", text: "Search, tap a vest and choose the player who wears it. The club remembers it, also on the website; you only change it when a vest goes to someone else." },
  { title: "Record", text: "Each player starts his vest with a short press on the button once the light is blue, and stops it after the training with one more press." },
  { title: "Read and upload", text: "After the training: search, tap a vest, tap the newest recording and upload it. It goes to the player linked to that vest, marked as club data." },
];

function TeamGuide() {
  const { c } = useTheme();
  return (
    <>
      <Section>{t("How it works")}</Section>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {TEAM_STEPS.map((step, index) => (
          <View key={step.title} style={{ flexDirection: "row", gap: 12, paddingVertical: 10, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: c.green, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 13, fontWeight: "900", color: c.green }}>{index + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{t(step.title)}</Text>
              <Muted>{t(step.text)}</Muted>
            </View>
          </View>
        ))}
      </Card>
      <Guide hasVest={false} lightsOnly />
    </>
  );
}

type Download = { file: VestFile; points: TrackPoint[]; seconds: number };

function Reader({
  found,
  myVest,
  onMyVest,
  onUploaded,
  onBack,
  canUpload,
  team,
  onTeam,
}: {
  canUpload: boolean;
  team: Team | null;
  onTeam: (team: Team) => void;
  found: FoundVest;
  myVest: MyVest | null;
  onMyVest: (vest: MyVest | null) => void;
  onUploaded: () => void;
  onBack: () => void;
}) {
  const { c } = useTheme();
  const [vest, setVest] = useState<VestConnection | null>(null);
  const [status, setStatus] = useState<VestStatus | null>(null);
  // Remember the battery level, so Home can show it without connecting.
  useEffect(() => {
    if (status) saveBattery({ vestId: found.id, percent: status.batteryPercent, at: Date.now() });
  }, [status, found.id]);
  const [files, setFiles] = useState<VestFile[] | null>(null);
  const [busy, setBusy] = useState(t("Connecting…"));
  const [progress, setProgress] = useState(0);
  // The recording being read, for the progress animation.
  const [reading, setReading] = useState<VestFile | null>(null);
  const [download, setDownload] = useState<Download | null>(null);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const [uploaded, setUploaded] = useState<Set<string>>(new Set());
  const isMine = myVest?.id === found.id;

  useEffect(() => {
    loadUploaded().then(setUploaded);
  }, []);

  useEffect(() => {
    loadHidden().then(setHidden);
  }, []);

  function removeFromList(file: VestFile) {
    Alert.alert(t("Remove this recording from the list?"), t("The vest itself has no delete button: the recording stays on it until the vest overwrites its oldest recordings."), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Remove"),
        style: "destructive",
        onPress: async () => {
          const next = new Set(hidden);
          next.add(sessionKey(found.id, file));
          setHidden(next);
          await saveHidden(next);
          if (download?.file === file) setDownload(null);
        },
      },
    ]);
  }

  const isShort = (file: VestFile) => file.length > 0 && durationSeconds(file) < SHORT_SECONDS;
  const isHidden = (file: VestFile) => hidden.has(sessionKey(found.id, file)) || isShort(file);
  const visibleFiles = (files ?? []).filter((file) => showAll || !isHidden(file));
  const hiddenCount = (files ?? []).filter(isHidden).length;
  const [nickname, setNickname] = useState(isMine ? myVest.nickname : "");

  useEffect(() => {
    const connection = new VestConnection(found.id, found.name);
    let alive = true;
    (async () => {
      try {
        await connection.connect();
        if (!alive) return;
        setVest(connection);
        setStatus(await connection.status());
        setFiles(await connection.files());
      } catch (e) {
        if (alive) setError(t(e instanceof Error ? e.message : String(e)));
      } finally {
        if (alive) setBusy("");
      }
    })();
    return () => {
      alive = false;
      connection.disconnect();
    };
  }, [found.id, found.name]);

  async function get(file: VestFile) {
    if (!vest) return;
    setError("");
    setDownload(null);
    setProgress(0);
    setBusy(t("Downloading…"));
    setReading(file);
    await activateKeepAwakeAsync().catch(() => undefined);
    const started = Date.now();
    try {
      const points = await vest.download(file, setProgress);
      setDownload({ file, points, seconds: Math.round((Date.now() - started) / 1000) });
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
    } finally {
      deactivateKeepAwake();
      setBusy("");
      setReading(null);
    }
  }

  async function refresh() {
    if (!vest) return;
    setError("");
    try {
      setStatus(await vest.status());
      setFiles(await vest.files());
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
    }
  }

  async function record(start: boolean) {
    if (!vest) return;
    setError("");
    setBusy(start ? t("Starting…") : t("Stopping…"));
    try {
      if (start) await vest.startRecording();
      else await vest.stopRecording();
      // Give the vest a moment, then show its new state and sessions.
      await new Promise((resolve) => setTimeout(resolve, 800));
      setStatus(await vest.status());
      setFiles(await vest.files());
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy("");
    }
  }

  async function keepAsMine() {
    const value = { id: found.id, code: found.name, nickname: nickname.trim() };
    await saveMyVest(value);
    onMyVest(value);
  }

  return (
    <Page>
      <Back onPress={onBack} />
      <Title>{isMine && myVest?.nickname ? myVest.nickname : found.name}</Title>
      {!!error && <ErrorText>{error}</ErrorText>}
      {reading ? (
        <ReadFlow count={progress} total={reading.length > 0 ? reading.length : null} />
      ) : (
        !!busy && <Busy text={`${busy}${progress > 0 ? ` ${t("{count} positions", { count: progress })}` : ""}`} />
      )}

      {status && (
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Strong>{t("Battery {percent}%", { percent: status.batteryPercent })}</Strong>
            <Text style={{ fontWeight: "800", fontSize: 12, color: status.recording ? c.error : status.hasGps ? c.green : c.muted }}>
              {status.recording ? t("Recording") : status.hasGps ? t("GPS ready") : t("No GPS")}
            </Text>
          </View>
          <Muted>{found.name}</Muted>
          {status.recording ? (
            <Button label={t("Stop recording")} onPress={() => record(false)} disabled={!!busy} />
          ) : (
            <Button label={t("Start recording")} onPress={() => record(true)} disabled={!!busy} />
          )}
          {!status.recording && !status.hasGps && <Muted>{t("Wait outside until the light is blue (GPS found) before you start.")}</Muted>}
          <Pressable onPress={refresh} disabled={!!busy} style={{ paddingTop: 2 }}>
            <Muted center>{t("Refresh")}</Muted>
          </Pressable>
        </Card>
      )}

      {vest && team && <PlayerCard team={team} vestName={found.name} onTeam={onTeam} />}

      {vest && !team && (
        <Card>
          <Label>{t("My vest")}</Label>
          <Input placeholder={t("e.g. Kobe's vest")} value={nickname} onChangeText={setNickname} maxLength={40} />
          <Button label={isMine ? t("Save") : t("Make this my vest")} onPress={keepAsMine} secondary />
          {isMine && (
            <Pressable
              onPress={async () => {
                await saveMyVest(null);
                onMyVest(null);
              }}
              style={{ paddingVertical: 4 }}
            >
              <Muted center>{t("Unlink")}</Muted>
            </Pressable>
          )}
        </Card>
      )}

      {files && (
        <>
          <Section>{t("Sessions on the vest")}</Section>
          {visibleFiles.length === 0 && <Muted>{t("No sessions on the vest.")}</Muted>}
          {visibleFiles.map((file, index) => {
            const empty = file.length === 0;
            const seconds = durationSeconds(file);
            return (
              <Card key={`${index}-${file.id}`} onPress={() => get(file)} disabled={!!busy || empty} style={empty || isHidden(file) ? { opacity: 0.55 } : undefined}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Strong>{empty ? t("Empty (ready for the next recording)") : sessionDateTime(file)}</Strong>
                  {uploaded.has(sessionKey(found.id, file)) && <Text style={{ fontSize: 12, fontWeight: "800", color: c.green }}>{t("Uploaded ✓")}</Text>}
                </View>
                <Muted>
                  {seconds < 60 && !empty
                    ? t("{points} positions · {seconds} s", { points: file.length, seconds: Math.round(seconds) })
                    : t("{points} positions · {minutes} min", { points: file.length, minutes: Math.round(seconds / 60) })}
                </Muted>
                {!empty && !hidden.has(sessionKey(found.id, file)) && (
                  <Pressable onPress={() => removeFromList(file)} style={{ alignSelf: "flex-start", paddingTop: 2 }}>
                    <Text style={{ color: c.muted, fontSize: 12, fontWeight: "700" }}>{t("Remove from the list")}</Text>
                  </Pressable>
                )}
              </Card>
            );
          })}
          {hiddenCount > 0 && (
            <Pressable onPress={() => setShowAll(!showAll)} style={{ paddingVertical: 6 }}>
              <Muted center>
                {showAll
                  ? t("Hide short and removed recordings")
                  : t("{count} short or removed recordings hidden · show", { count: hiddenCount })}
              </Muted>
            </Pressable>
          )}
        </>
      )}

      {download && vest && (
        <Result
          download={download}
          vestName={vest.name}
          onUploaded={onUploaded}
          canUpload={team ? !!playerOfVest(team, vest.name) : canUpload}
          onDone={async () => {
            const key = sessionKey(found.id, download.file);
            await markUploaded(key);
            setUploaded((set) => new Set([...set, key]));
          }}
          player={team ? playerOfVest(team, vest.name) : null}
          trainer={!!team}
        />
      )}
      <View style={{ height: 1, backgroundColor: c.line, marginTop: 8 }} />
      <Muted center>{t("The app only reads the vest: nothing on it is changed or deleted.")}</Muted>
    </Page>
  );
}

function Result({
  download,
  vestName,
  onUploaded,
  canUpload,
  player,
  trainer,
  onDone,
}: {
  /** Remember that this recording is uploaded (for the list and the team read). */
  onDone: () => void;
  download: Download;
  vestName: string;
  onUploaded: () => void;
  canUpload: boolean;
  /** Trainer mode: the player this vest is linked to. */
  player: { id: string; name: string } | null;
  trainer: boolean;
}) {
  const { c } = useTheme();
  const [type, setType] = useState<"match" | "training">("match");
  // Optional answers for a match: opponent, result, position, own mark and note.
  const [answers, setAnswers] = useState<MatchAnswers>({ opponent: null, details: NO_MATCH_DETAILS });
  // The match planned on Match day: opponent and home or away are already filled in.
  useEffect(() => {
    plannedMatchAnswers().then((planned) => {
      if (planned) setAnswers((current) => (current.opponent || current.details.venue ? current : planned));
    });
  }, []);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Field[]>([]);
  const [fieldId, setFieldId] = useState<string>("");
  const { points } = download;
  const { metres, top } = roughNumbers(points);
  const minutes = points.length ? Math.round(points[points.length - 1].ms / 60000) : 0;
  const field = fields.find((f) => f.id === fieldId) ?? null;
  const json = () =>
    // Same file content for the player and the trainer, so the platform can spot the same recording twice.
    toVestSessionJson(download.file, points, vestName, "ATHLETE-XCEL app", field ? { name: field.name, corners: field.corners } : null);

  useEffect(() => {
    loadAllFields().then((list) => {
      setFields(list);
      // The field the session was played on, if it is saved.
      setFieldId(fieldOf(list, points)?.id ?? "");
    });
  }, [points]);

  async function upload() {
    setError("");
    setState("busy");
    const result = await uploadSession(json(), type, player?.id, type === "match" ? answers : undefined);
    if (result.ok) {
      setState("done");
      onDone();
      onUploaded();
    } else {
      setState("idle");
      setError(result.error === "signin" ? t("Please sign in again.") : t(result.error));
    }
  }

  async function share() {
    const file = new File(Paths.cache, `ATHLETE-XCEL_${vestName.replace(/\W/g, "")}_${download.file.id}.json`);
    await file.write(JSON.stringify(json()));
    await shareAsync(file.uri, { mimeType: "application/json" });
  }

  return (
    <Card>
      <Strong>{t("Downloaded in {seconds} s", { seconds: download.seconds })}</Strong>
      <Muted>
        {t("{count} positions", { count: points.length })} ·{" "}
        {t("{minutes} min · about {km} km · top about {kmh} km/h", { minutes, km: (metres / 1000).toFixed(2), kmh: top.toFixed(1) })}
      </Muted>
      {points.length < 20 || (points[points.length - 1]?.ms ?? 0) < 60000 ? (
        <Muted>{t("Recordings shorter than a minute are not uploaded.")}</Muted>
      ) : !canUpload ? (
        <Muted>
          {trainer
            ? t("Link this vest to a player first (above), then upload.")
            : t("Sign in with a player account to upload. Trainers will get their own mode to read the vests of the team.")}
        </Muted>
      ) : state === "busy" ? (
        <UploadRing done={false} label={player ? t("Uploading for {name}…", { name: player.name }) : undefined} />
      ) : state === "done" ? (
        <UploadRing
          done
          label={player ? t("Uploaded for {name}. You can see it on the platform.", { name: player.name }) : t("Uploaded. You can see it on the platform.")}
        />
      ) : (
        <>
          {player && <Strong>{t("For {name}", { name: player.name })}</Strong>}
          <Label>{t("Field")}</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[{ id: "", name: t("No field") }, ...fields].map((item) => {
              const on = item.id === fieldId;
              return (
                <Pressable
                  key={item.id || "none"}
                  onPress={() => setFieldId(item.id)}
                  style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: c.green, backgroundColor: on ? c.green : "transparent" }}
                >
                  <Text style={{ color: on ? c.onGreen : c.green, fontWeight: "700", fontSize: 13 }}>{item.name}</Text>
                </Pressable>
              );
            })}
          </View>
          {!field && <Muted>{t("Without a field there is no heat map or replay.")}</Muted>}
          <Label>{t("Type")}</Label>
          <Choice
            options={[
              { value: "match", label: t("Match") },
              { value: "training", label: t("Training") },
            ]}
            value={type}
            onChange={setType}
          />
          {type === "match" && (
            <>
              <View style={{ height: 1, backgroundColor: c.line, marginVertical: 6 }} />
              <Strong>{t("About the match")}</Strong>
              <Muted>{t("All optional. You can also fill them in later.")}</Muted>
              {/* A trainer never gives a mark for a player: only the player himself. */}
              <MatchQuestions value={answers} onChange={setAnswers} ownMatch={!trainer} />
            </>
          )}
          <Button label={t("Upload to ATHLETE-XCEL")} onPress={upload} />
        </>
      )}
      {!!error && <ErrorText>{error}</ErrorText>}
      <Button label={t("Share file")} onPress={share} secondary />
    </Card>
  );
}

/* A first check on the phone; the platform does the real calculation. */
function roughNumbers(points: TrackPoint[]) {
  let metres = 0;
  let top = 0;
  for (let i = 1; i < points.length; i++) {
    const d = metresBetween(points[i - 1], points[i]);
    const s = (points[i].ms - points[i - 1].ms) / 1000;
    if (s > 0 && s <= 5 && d / s < 12) metres += d;
  }
  for (let i = 0, j = 0; i < points.length; i++) {
    while (j < points.length && points[j].ms - points[i].ms < 1000) j++;
    if (j >= points.length) break;
    const s = (points[j].ms - points[i].ms) / 1000;
    const kmh = (metresBetween(points[i], points[j]) / s) * 3.6;
    if (s <= 2 && kmh < 40) top = Math.max(top, kmh);
  }
  return { metres, top };
}
