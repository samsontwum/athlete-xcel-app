import { useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { Back, Busy, Button, Card, ErrorText, Input, Label, Muted, Page, Stat, Strong, Title } from "../../ui";
import { useTheme } from "../../theme";
import { loadPendingCallUps, resendCallUp, sendCallUps, type ClubContext, type PendingCallUp, type SquadFeel } from "../../club";
import { ageGroupLabel, formatDay, playerScore, type ClubPlayer } from "../../shared/clubData";
import { LOAD_STATUS_NAMES, YOUNG_LOAD_TIP, loadAdvice, playerEffort, squadLoad, type PlayerLoad } from "../../shared/training";
import { per90Stats, isTrainingSession } from "../../shared/sessionMath";
import { average, QUESTIONS } from "../../shared/wellness";
import { Avatar, Chip, Group, GroupRow, Heading, one } from "./common";
import { formatDate, t } from "../../i18n";

/*
 * Trainer mode, the squad: every player with his last session and load
 * this week; a player's page with his numbers and sessions; and calling
 * up new players by email (the same call-up as on the website).
 */
export default function Squad({
  context,
  feel,
  open,
  onOpen,
  onSession,
  adding,
  onAdding,
}: {
  context: ClubContext | null;
  feel: SquadFeel[];
  open: string | null;
  onOpen: (id: string | null) => void;
  onSession: (id: number) => void;
  adding: boolean;
  onAdding: (adding: boolean) => void;
}) {
  const { c } = useTheme();
  const [query, setQuery] = useState("");
  const load = useMemo(() => (context ? squadLoad(context.players, context.matches) : null), [context]);

  if (!context)
    return (
      <Page>
        <Busy text={t("Loading…")} />
      </Page>
    );
  if (adding && context.manages) return <AddPlayers context={context} onBack={() => onAdding(false)} />;
  const player = open ? context.players.find((item) => item.id === open) : null;
  if (player) return <PlayerPage context={context} player={player} load={load?.players.find((row) => row.id === player.id) ?? null} feel={feel.find((row) => row.id === player.id) ?? null} onBack={() => onOpen(null)} onSession={onSession} />;

  const now = Date.now();
  const lastOf = (id: string) => context.matches.filter((match) => match.player_id === id && match.match_date).map((match) => match.match_date as string).sort().pop() ?? null;
  const list = context.players.filter((item) => (item.full_name ?? "").toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Page>
      <Title>{t("My squad")}</Title>
      <Muted>
        {context.players.length === 1 ? t("1 player") : t("{count} players", { count: context.players.length })}
        {context.freePlaces !== null ? ` · ${t("{count} places left", { count: context.freePlaces })}` : ""}
      </Muted>
      {context.manages && <Button label={t("Add players")} onPress={() => onAdding(true)} />}
      {context.players.length > 6 && <Input placeholder={t("Search a player")} value={query} onChangeText={setQuery} autoCorrect={false} />}
      {context.players.length === 0 ? (
        <Card style={{ borderRadius: 24 }}>
          <Muted>{context.manages ? t("No players in your club yet. Call them up: each one gets an email to join your squad.") : t("No players here yet. The club or the trainer adds them.")}</Muted>
        </Card>
      ) : (
        <Group>
          {list.map((item, index) => {
            const status = load?.players.find((row) => row.id === item.id) ?? null;
            const last = lastOf(item.id);
            return (
              <GroupRow key={item.id} first={index === 0} onPress={() => onOpen(item.id)}>
                <Avatar name={item.full_name} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{item.full_name || t("Unnamed player")}</Text>
                  <Muted>{[item.position ? t(item.position) : null, ageGroupLabel(item.date_of_birth, now), last ? formatDay(last) : t("No data yet")].filter(Boolean).join(" · ")}</Muted>
                </View>
                {status && status.status !== "good" && <Chip label={t(LOAD_STATUS_NAMES[status.status])} status={status.status} />}
                <Text style={{ fontSize: 20, color: c.muted }}>›</Text>
              </GroupRow>
            );
          })}
        </Group>
      )}
    </Page>
  );
}

function PlayerPage({
  context,
  player,
  load,
  feel,
  onBack,
  onSession,
}: {
  context: ClubContext;
  player: ClubPlayer;
  load: PlayerLoad | null;
  feel: SquadFeel | null;
  onBack: () => void;
  onSession: (id: number) => void;
}) {
  const { c } = useTheme();
  const now = Date.now();
  const own = context.matches.filter((match) => match.player_id === player.id && match.review_status !== "rejected");
  const score = playerScore(player, own.slice(-3));
  const effort = playerEffort([player], context.matches, now)[0];
  const matches = own.filter((match) => !isTrainingSession(match));
  const per90 = matches.length ? per90Stats(matches) : null;
  const sessions = [...own].sort((a, b) => String(b.match_date).localeCompare(String(a.match_date))).slice(0, 15);
  const advice = load ? loadAdvice(load.status) : null;
  const latestFeel = feel?.checks[0] ?? null;

  return (
    <Page>
      <Back onPress={onBack} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Avatar name={player.full_name} size={56} />
        <View style={{ flex: 1 }}>
          <Title>{player.full_name || t("Unnamed player")}</Title>
          <Muted>{[player.position ? t(player.position) : null, ageGroupLabel(player.date_of_birth, now)].filter(Boolean).join(" · ") || t("Profile incomplete")}</Muted>
        </View>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Stat label={t("Score (last 3)")} value={score ? String(Math.round(score.overall)) : "–"} />
        <Stat label={t("Trainings (4 weeks)")} value={String(effort?.sessions ?? 0)} />
        <Stat label={t("Distance per training")} value={one(effort?.avgDistanceKm)} unit="km" />
        <Stat label={t("Top speed (4 weeks)")} value={one(effort?.topSpeedKmh)} unit="km/h" />
      </View>
      {effort?.trendPct !== null && effort?.trendPct !== undefined && (
        <Muted>
          {effort.trendPct >= 0
            ? t("{percent}% more distance per training than the 4 weeks before.", { percent: effort.trendPct })
            : t("{percent}% less distance per training than the 4 weeks before.", { percent: Math.abs(effort.trendPct) })}
        </Muted>
      )}

      {load && advice && (
        <Card style={{ borderRadius: 24 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Label>{t("Load this week")}</Label>
            <Chip label={t(LOAD_STATUS_NAMES[load.status])} status={load.status} />
          </View>
          <Strong>{advice.title}</Strong>
          <Muted>{t("{km} km this week, usually {usual} km.", { km: one(load.thisWeekKm), usual: one(load.usualWeekKm) })}</Muted>
          {advice.tips.map((tip) => (
            <Muted key={tip}>• {tip}</Muted>
          ))}
          {load.young && <Muted>• {t(YOUNG_LOAD_TIP)}</Muted>}
        </Card>
      )}

      {latestFeel && (
        <Card style={{ borderRadius: 24 }}>
          <Label>{t("Daily check-in")}</Label>
          <Strong>
            {formatDate(latestFeel.day, { weekday: "long", day: "numeric", month: "short" })} · {average(latestFeel).toFixed(1)} / 5
          </Strong>
          <Muted>{QUESTIONS.map((question) => `${t(question.short)} ${latestFeel[question.key]}`).join(" · ")}</Muted>
          {!!latestFeel.note && <Muted>“{latestFeel.note}”</Muted>}
        </Card>
      )}

      {per90 && (
        <>
          <Heading>{t("Per 90 minutes in matches")}</Heading>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label={t("Distance")} value={one(per90.distance)} unit="km" />
            <Stat label={t("High intensity")} value={one(per90.highIntensityDistance, 2)} unit="km" />
            <Stat label={t("Sprint distance")} value={one(per90.sprintDistance, 2)} unit="km" />
            <Stat label={t("Top speed")} value={one(per90.topSpeed)} unit="km/h" />
          </View>
          <Muted>{t("{count} matches · {minutes} minutes played", { count: per90.matches, minutes: per90.minutes })}</Muted>
        </>
      )}

      <Heading>{t("Sessions")}</Heading>
      {sessions.length === 0 ? (
        <Muted>{t("No sessions yet")}</Muted>
      ) : (
        <Group>
          {sessions.map((session, index) => (
            <GroupRow key={session.id} first={index === 0} onPress={() => onSession(Number(session.id))}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>
                  {formatDate(session.match_date, { weekday: "short", day: "numeric", month: "short" })} · {isTrainingSession(session) ? t("Training") : t("Match")}
                </Text>
                <Muted>
                  {[session.distance_km !== null && session.distance_km !== undefined ? `${one(Number(session.distance_km))} km` : null, session.top_speed_kmh ? `${one(Number(session.top_speed_kmh))} km/h` : null, session.minutes_played ? `${session.minutes_played} min` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </Muted>
              </View>
              <Text style={{ fontSize: 20, color: c.muted }}>›</Text>
            </GroupRow>
          ))}
        </Group>
      )}
    </Page>
  );
}

type Row = { name: string; email: string };

function AddPlayers({ context, onBack }: { context: ClubContext; onBack: () => void }) {
  const { c } = useTheme();
  const [rows, setRows] = useState<Row[]>([{ name: "", email: "" }]);
  const [youth, setYouth] = useState(false);
  const [squad, setSquad] = useState("");
  // A trainer always calls up for his own team; the club may leave it open.
  const teams = context.teams ?? [];
  const [team, setTeam] = useState(context.myTeams?.[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, setPending] = useState<PendingCallUp[] | null>(null);
  const [resent, setResent] = useState<string[]>([]);

  useEffect(() => {
    loadPendingCallUps(context.club.id).then(setPending).catch(() => setPending([]));
  }, [context.club.id, done]);

  const valid = rows.filter((row) => row.name.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()));

  async function send() {
    setError("");
    setDone("");
    if (!valid.length) return setError(t("Fill in a name and an email address."));
    setBusy(true);
    try {
      await sendCallUps(context.club.id, valid.map((row) => ({ name: row.name.trim(), email: row.email.trim() })), { youth, squad: squad.trim(), team, note: note.trim() });
      setDone(valid.length === 1 ? t("1 call-up sent.") : t("{count} call-ups sent.", { count: valid.length }));
      setRows([{ name: "", email: "" }]);
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <Back onPress={onBack} />
      <Title>{t("Add players")}</Title>
      <Muted>{t("Every player gets a personal call-up by email. Once he accepts, he is in your squad and his sessions are yours to see.")}</Muted>
      {context.freePlaces !== null && <Muted>{t("{count} places left", { count: context.freePlaces })}</Muted>}

      <Card style={{ borderRadius: 24 }}>
        {rows.map((row, index) => (
          <View key={index} style={{ gap: 8, paddingTop: index ? 10 : 0, borderTopWidth: index ? 1 : 0, borderTopColor: c.line }}>
            <Input placeholder={t("Name of the player")} value={row.name} onChangeText={(name) => setRows((list) => list.map((item, i) => (i === index ? { ...item, name } : item)))} />
            <Input
              placeholder={youth ? t("Email of a parent") : t("Email address")}
              value={row.email}
              onChangeText={(email) => setRows((list) => list.map((item, i) => (i === index ? { ...item, email } : item)))}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        ))}
        {rows.length < 30 && (
          <Pressable onPress={() => setRows((list) => [...list, { name: "", email: "" }])} style={{ paddingVertical: 6 }}>
            <Text style={{ color: c.green, fontWeight: "800" }}>+ {t("Another player")}</Text>
          </Pressable>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 }}>
          <View style={{ flex: 1 }}>
            <Strong>{t("Players under 16")}</Strong>
            <Muted>{t("The call-up goes to a parent, who agrees for the player.")}</Muted>
          </View>
          <Switch value={youth} onValueChange={setYouth} trackColor={{ true: c.green, false: c.line }} />
        </View>
        {teams.length > 0 && !(context.myTeams?.length === 1) && (
          <>
            <Label>{t("Team")}</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {teams.map((item) => {
                const on = item.id === team;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setTeam(on && !context.myTeams ? "" : item.id)}
                    accessibilityState={{ selected: on }}
                    style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: on ? c.green : c.line, backgroundColor: on ? c.green : "transparent" }}
                  >
                    <Text style={{ color: on ? c.onGreen : c.ink, fontWeight: "700", fontSize: 13 }}>{item.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
        {!team && <Input placeholder={t("Squad, e.g. U17")} value={squad} onChangeText={setSquad} maxLength={40} />}
        <Input placeholder={t("Note for the players (optional)")} value={note} onChangeText={setNote} multiline maxLength={300} style={{ minHeight: 70, textAlignVertical: "top" }} />
        <Button label={busy ? t("Sending…") : valid.length > 1 ? t("Send {count} call-ups", { count: valid.length }) : t("Send call-up")} onPress={send} disabled={busy} />
        {!!error && <ErrorText>{error}</ErrorText>}
        {!!done && <Strong color={c.green}>{done}</Strong>}
      </Card>

      <Heading>{t("Waiting for an answer")}</Heading>
      {pending === null ? (
        <Busy text={t("Loading…")} />
      ) : pending.length === 0 ? (
        <Muted>{t("No open call-ups.")}</Muted>
      ) : (
        <Group>
          {pending.map((item, index) => (
            <GroupRow key={item.id} first={index === 0}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{item.name}</Text>
                <Muted>{t("Expires {date}", { date: formatDay(item.expires) })}</Muted>
              </View>
              {resent.includes(item.id) ? (
                <Text style={{ color: c.green, fontWeight: "800" }}>{t("Sent ✓")}</Text>
              ) : (
                <Pressable
                  onPress={() =>
                    resendCallUp(item.id)
                      .then(() => setResent((list) => [...list, item.id]))
                      .catch((e) => setError(t(e instanceof Error ? e.message : String(e))))
                  }
                  style={{ paddingVertical: 6, paddingHorizontal: 10 }}
                >
                  <Text style={{ color: c.green, fontWeight: "800" }}>{t("Resend")}</Text>
                </Pressable>
              )}
            </GroupRow>
          ))}
        </Group>
      )}
    </Page>
  );
}
