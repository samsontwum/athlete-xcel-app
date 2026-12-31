import { useMemo, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { Busy, Button, Card, ErrorText, Input, Label, Muted, Page, Strong, Title } from "../../ui";
import { useTheme } from "../../theme";
import { contextOfTeam, saveClubVests, type ClubContext } from "../../club";
import { coachTips } from "../../shared/coachTips";
import { LOAD_STATUS_NAMES, YOUNG_LOAD_TIP, loadAdvice, squadLoad, trainingWeeks, type LoadStatus } from "../../shared/training";
import { formatDay } from "../../shared/clubData";
import type { ClubTeam } from "../../shared/teams";
import { vestRhythm } from "../../shared/vestRhythm";
import { Chip, Group, GroupRow, Heading, one } from "./common";
import { locale, t } from "../../i18n";

/*
 * Trainer mode, training: what the squad could train on (coach tips), the
 * load of each player this week, attendance over 8 weeks and the vest
 * rotation. Same rules as the Training page and club home of the website.
 */
export default function Training({ context, onPlayer, onChanged }: { context: ClubContext | null; onPlayer: (id: string) => void; onChanged: () => void }) {
  const { c } = useTheme();
  const tips = useMemo(() => (context ? coachTips(context) : null), [context]);
  const load = useMemo(() => (context ? squadLoad(context.players, context.matches) : null), [context]);
  const weeks = useMemo(() => (context ? trainingWeeks(context.matches) : []), [context]);
  const [openTip, setOpenTip] = useState(0);
  const [vestsOpen, setVestsOpen] = useState(false);

  if (!context || !tips || !load)
    return (
      <Page>
        <Busy text={t("Loading…")} />
      </Page>
    );

  const maxAttendance = Math.max(1, ...weeks.map((week) => week.attendance));
  const groups: LoadStatus[] = ["risk", "watch", "low", "good"];

  return (
    <Page>
      <Title>{t("Training")}</Title>

      <Heading>{t("What your squad could train on")}</Heading>
      {tips.status === "not_enough_data" ? (
        <Card style={{ borderRadius: 24 }}>
          <Muted>{t("We give tips once at least 3 players have 2 or more sessions in the last 6 weeks.")}</Muted>
        </Card>
      ) : tips.status === "all_good" ? (
        <Card style={{ borderRadius: 24 }}>
          <Strong color={c.green}>{t("No clear gaps right now")}</Strong>
          <Muted>{t("Most players are at or above what is typical for their age in every area we can measure. Keep the current training load and keep importing sessions.")}</Muted>
        </Card>
      ) : (
        tips.tips.map((tip, index) => {
          const open = openTip === index;
          return (
            <Card key={tip.area} onPress={() => setOpenTip(open ? -1 : index)} style={{ borderRadius: 24 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Strong>{t(tip.title)}</Strong>
                <View style={{ flex: 1 }} />
                <Text style={{ fontSize: 18, color: c.muted }}>{open ? "−" : "+"}</Text>
              </View>
              <Muted>{tip.why}</Muted>
              {open && (
                <>
                  {tip.drills.map((drill) => (
                    <Text key={drill} style={{ fontSize: 14, color: c.ink, lineHeight: 20 }}>
                      • {t(drill)}
                    </Text>
                  ))}
                  {!!tip.note && <Muted>{t(tip.note)}</Muted>}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                    {tip.players.slice(0, 10).map((player) => (
                      <Pressable key={player.id} onPress={() => onPlayer(player.id)} style={{ borderWidth: 1, borderColor: c.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: c.ink }}>{player.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
            </Card>
          );
        })
      )}
      <Muted>{t("Training suggestions based on your squad's data, compared with what is typical for each age group. Always adapt them to your players.")}</Muted>

      <Heading>{t("Load this week")}</Heading>
      <Muted>{t("Running in the last 7 days against a usual week of the same player. Between 0.8 and 1.3 times is the healthy zone.")}</Muted>
      {load.players.length === 0 ? (
        <Muted>{t("Not enough weeks with data yet to compare.")}</Muted>
      ) : (
        groups
          .map((status) => ({ status, rows: load.players.filter((row) => row.status === status) }))
          .filter((group) => group.rows.length)
          .map((group) => {
            const advice = loadAdvice(group.status);
            return (
              <View key={group.status} style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
                  <Chip label={t(LOAD_STATUS_NAMES[group.status])} status={group.status} />
                  <Text style={{ fontSize: 14, fontWeight: "800", color: c.ink }}>{advice.title}</Text>
                </View>
                <Group>
                  {group.rows.map((row, index) => (
                    <GroupRow key={row.id} first={index === 0} onPress={() => onPlayer(row.id)}>
                      <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: c.ink }}>{row.name}</Text>
                      <Muted>{t("{km} km · usually {usual}", { km: one(row.thisWeekKm), usual: one(row.usualWeekKm) })}</Muted>
                    </GroupRow>
                  ))}
                </Group>
                {group.status !== "good" && advice.tips.map((tip) => <Muted key={tip}>• {tip}</Muted>)}
                {group.status !== "good" && group.rows.some((row) => row.young) && <Muted>• {t(YOUNG_LOAD_TIP)}</Muted>}
              </View>
            );
          })
      )}
      {load.unknown > 0 && <Muted>{t("{count} players have too few weeks with data to compare.", { count: load.unknown })}</Muted>}

      <Heading>{t("Attendance")}</Heading>
      <Card style={{ borderRadius: 24 }}>
        {weeks.map((week) => (
          <View key={week.week} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 3 }}>
            <Text style={{ width: 56, fontSize: 12, color: c.muted }}>{new Date(`${week.week}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short" })}</Text>
            <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: c.line, overflow: "hidden" }}>
              <View style={{ width: `${(week.attendance / maxAttendance) * 100}%`, height: 12, backgroundColor: c.green }} />
            </View>
            <Text style={{ width: 92, textAlign: "right", fontSize: 12, fontWeight: "700", color: c.ink }}>
              {t("{days} days · {count}", { days: week.sessions, count: week.attendance })}
            </Text>
          </View>
        ))}
        <Muted>{t("Per week: training days, and how many players trained in total.")}</Muted>
      </Card>

      {context.myTeams && !context.hasVests && !vestsOpen ? (
        <Button label={t("Our team uses GPS vests")} onPress={() => setVestsOpen(true)} secondary />
      ) : (context.myTeams?.length ?? 0) > 1 ? (
        context.myTeams!.map((team) => <Vests key={team.id} context={contextOfTeam(context, team.id)} team={team} onChanged={onChanged} />)
      ) : (
        <Vests context={context} team={context.myTeams?.[0]} onChanged={onChanged} />
      )}
    </Page>
  );
}

/* Shared vests: who should wear one next, and the settings that pace streaks and awards (components/VestRotation). */
function Vests({ context, team, onChanged }: { context: ClubContext; team?: ClubTeam; onChanged: () => void }) {
  const { c } = useTheme();
  const [vests, setVests] = useState(context.club.vest_count ?? null);
  const [trainings, setTrainings] = useState(context.club.trainings_per_week ?? null);
  const [editing, setEditing] = useState(false);
  const [shared, setShared] = useState(vests !== null);
  const [vestInput, setVestInput] = useState(String(vests ?? 7));
  const [trainingInput, setTrainingInput] = useState(String(trainings ?? 3));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const rhythm = vestRhythm({ vestCount: vests, trainingsPerWeek: trainings, squadSize: context.players.length });
  const rotating = Boolean(vests && context.players.length > vests);
  const next = useMemo(() => {
    if (!vests) return [];
    const last = new Map<string, string>();
    for (const match of context.matches) if (match.match_date) last.set(match.player_id, match.match_date);
    return [...context.players]
      .map((player) => ({ player, last: last.get(player.id) ?? null }))
      .sort((a, b) => (a.last ?? "").localeCompare(b.last ?? "") || (a.player.full_name ?? "").localeCompare(b.player.full_name ?? ""))
      .slice(0, vests);
  }, [vests, context]);

  async function save() {
    const nextVests = shared ? Math.round(Number(vestInput)) : null;
    const nextTrainings = Math.round(Number(trainingInput));
    if (shared && !(nextVests && nextVests >= 1 && nextVests <= 100)) return setError(t("Fill in how many vests you have."));
    if (!(nextTrainings >= 1 && nextTrainings <= 14)) return setError(t("Fill in how many times a week you train (1 to 14)."));
    setBusy(true);
    setError("");
    try {
      await saveClubVests(context.club.id, nextVests, nextTrainings, team?.id);
      setVests(nextVests);
      setTrainings(nextTrainings);
      setEditing(false);
      onChanged();
    } catch {
      setError(t("Saving didn't work. Try again in a moment."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Heading right={!editing ? <Text onPress={() => setEditing(true)} style={{ color: c.green, fontWeight: "800" }}>{t("Vest settings")}</Text> : undefined}>
        {`${rotating ? t("Next to wear a vest") : t("GPS vests")}${team ? ` · ${team.name}` : ""}`}
      </Heading>
      {editing || trainings === null ? (
        <Card style={{ borderRadius: 24 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Strong>{t("We share a few vests")}</Strong>
              <Muted>{t("Off: every player has his own vest.")}</Muted>
            </View>
            <Switch value={shared} onValueChange={setShared} trackColor={{ true: c.green, false: c.line }} />
          </View>
          {shared && (
            <>
              <Label>{t("Number of vests")}</Label>
              <Input value={vestInput} onChangeText={setVestInput} keyboardType="number-pad" maxLength={3} />
            </>
          )}
          <Label>{t("Trainings per week")}</Label>
          <Input value={trainingInput} onChangeText={setTrainingInput} keyboardType="number-pad" maxLength={2} />
          <Button label={busy ? t("Saving…") : t("Save")} onPress={save} disabled={busy} />
          {trainings !== null && <Button label={t("Cancel")} onPress={() => setEditing(false)} secondary />}
          {!!error && <ErrorText>{error}</ErrorText>}
        </Card>
      ) : (
        <>
          <Muted>
            {rotating
              ? rhythm.weeks === 1
                ? t("{vests} vests for {players} players, {trainings}× a week. Each player wears one about every week; streaks count per turn.", { vests: vests ?? 0, players: context.players.length, trainings })
                : t("{vests} vests for {players} players, {trainings}× a week. Each player wears one about every {weeks} weeks; streaks count per turn.", { vests: vests ?? 0, players: context.players.length, trainings, weeks: rhythm.weeks })
              : vests
                ? t("{vests} vests for {players} players, {trainings}× a week: enough for everyone for now. The rotation starts as soon as your squad has more players than vests.", { vests, players: context.players.length, trainings })
                : t("{trainings}× a week, every player has a vest.", { trainings })}
          </Muted>
          {rotating && (
            <Group>
              {next.map(({ player, last }, index) => (
                <GroupRow key={player.id} first={index === 0}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "#f2c230", alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 12, fontWeight: "900", color: "#111" }}>{index + 1}</Text>
                  </View>
                  <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: c.ink }}>{player.full_name || t("Unnamed player")}</Text>
                  <Muted>{last ? formatDay(last) : t("No vest yet")}</Muted>
                </GroupRow>
              ))}
            </Group>
          )}
          <Muted>{t("Sync every vest after each session, before it goes to the next player: a tracker keeps 15 recordings and then erases the oldest.")}</Muted>
        </>
      )}
    </>
  );
}
