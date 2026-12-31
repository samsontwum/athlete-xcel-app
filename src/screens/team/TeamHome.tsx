import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Busy, Card, ErrorText, Muted, Page, Strong } from "../../ui";
import { useTheme } from "../../theme";
import { attentionList, clubLine, type Attention, type ClubContext, type SquadFeel } from "../../club";
import { weekChallenge, weekRecap } from "../../shared/clubWeek";
import { ageGroupLabel, playerScore } from "../../shared/clubData";
import { average, belgianDay } from "../../shared/wellness";
import { Icon, PopMenu, RoundButton, type IconName, type MenuItem } from "../../nav";
import { Avatar, Group, GroupRow, Heading, SoftTile } from "./common";
import { t } from "../../i18n";

/*
 * Trainer home: the week of the squad, who needs attention, how the squad
 * feels, the week's challenge and who is in form. Like the club home page
 * of the website.
 */
export type TeamAction = "squad" | "training" | "vests" | "linkVest" | "startAll" | "stopAll" | "add" | "settings" | "signout";

export default function TeamHome({
  name,
  context,
  feel,
  error,
  onPlayer,
  onAction,
}: {
  name: string;
  context: ClubContext | null;
  feel: SquadFeel[];
  error: string;
  onPlayer: (id: string) => void;
  onAction: (action: TeamAction) => void;
}) {
  const { c } = useTheme();
  const [attention, setAttention] = useState<Attention[] | null>(null);
  const [menu, setMenu] = useState<"account" | "quick" | null>(null);

  useEffect(() => {
    if (context) attentionList(context, feel).then(setAttention).catch(() => setAttention([]));
  }, [context, feel]);

  // A team without GPS vests is not bothered with vest actions.
  const showVests = !context?.myTeams || Boolean(context.hasVests);
  const quick: MenuItem[] = [
    ...(showVests
      ? ([
          { heading: t("All vests of the team") },
          { icon: "record", label: t("Start all"), onPress: () => onAction("startAll") },
          { icon: "power", label: t("Stop all"), onPress: () => onAction("stopAll") },
          { icon: "download", label: t("Read all and upload"), onPress: () => onAction("vests") },
        ] satisfies MenuItem[])
      : ([{ icon: "vest", label: t("Link the first vest"), onPress: () => onAction("linkVest") }] satisfies MenuItem[])),
    "line",
    ...(context?.manages ? ([{ icon: "user", label: t("Add players"), onPress: () => onAction("add") }, "line"] satisfies MenuItem[]) : []),
    { icon: "stats", label: t("What to train on"), onPress: () => onAction("training") },
  ];
  const account: MenuItem[] = [
    { icon: "profile", label: t("My squad"), onPress: () => onAction("squad") },
    { icon: "gear", label: t("Settings"), onPress: () => onAction("settings") },
    { icon: "power", label: t("Sign out"), onPress: () => onAction("signout"), danger: true },
  ];

  if (error)
    return (
      <Page>
        <ErrorText>{error}</ErrorText>
      </Page>
    );
  if (!context)
    return (
      <Page>
        <Busy text={t("Loading…")} />
      </Page>
    );

  const recap = weekRecap(context);
  const challenge = weekChallenge(context);
  const now = Date.now();
  const inForm = context.players
    .map((player) => {
      const recent = context.matches.filter((match) => match.player_id === player.id).slice(-3);
      return { player, score: playerScore(player, recent)?.overall ?? -1 };
    })
    .filter((row) => row.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  const today = feel.filter((row) => row.checks[0] && row.checks[0].day === belgianDay()).length;
  const icons: Record<Attention["kind"], IconName> = { load: "stats", feel: "heart", quiet: "vest", callups: "user", profile: "profile" };

  return (
    <Page>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
        <RoundButton label={t("Menu: squad, settings")} onPress={() => setMenu("account")} tint>
          <Text style={{ fontSize: 19, fontWeight: "900", color: c.green }}>{(context.club.name.trim()[0] ?? "?").toUpperCase()}</Text>
        </RoundButton>
        <View style={{ flex: 1 }} />
        <RoundButton label={showVests ? t("Quick: start, stop and read all vests, add players") : t("Quick actions")} onPress={() => setMenu("quick")}>
          <Icon name="plus" size={24} color={c.ink} />
        </RoundButton>
      </View>
      <Text style={{ fontSize: 13, fontWeight: "800", color: c.green, letterSpacing: 1.2, textTransform: "uppercase", marginTop: 6 }}>{clubLine(context)}</Text>
      <Text style={{ fontSize: 30, fontWeight: "900", color: c.ink }}>{name ? t("Hello {name}", { name }) : t("Trainer mode")}</Text>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <SoftTile value={`${recap.activePlayers}/${recap.squad}`} label={t("players active this week")} tone="mint" onPress={() => onAction("squad")} />
        <SoftTile value={String(recap.sessions)} label={t("sessions this week (last week {count})", { count: recap.lastWeekSessions })} tone="sun" onPress={() => onAction("training")} />
      </View>

      <Heading>{t("Needs attention")}</Heading>
      {attention === null ? (
        <Busy text={t("Loading…")} />
      ) : attention.length === 0 ? (
        <Card style={{ borderRadius: 24 }}>
          <Strong color={c.green}>{t("Nothing needs your attention right now.")}</Strong>
        </Card>
      ) : (
        <Group>
          {attention.map((item, index) => (
            <GroupRow key={item.kind} first={index === 0} onPress={() => (item.ids.length === 1 ? onPlayer(item.ids[0]) : onAction(item.kind === "load" ? "training" : item.kind === "callups" ? "add" : "squad"))}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: item.kind === "load" || item.kind === "feel" ? "#fde4df" : c.card, alignItems: "center", justifyContent: "center" }}>
                <Icon name={icons[item.kind]} size={18} color={item.kind === "load" || item.kind === "feel" ? "#a32a14" : c.muted} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{item.title}</Text>
                <Muted>{item.text}</Muted>
              </View>
              <Text style={{ fontSize: 20, color: c.muted }}>›</Text>
            </GroupRow>
          ))}
        </Group>
      )}

      {feel.length > 0 && (
        <>
          <Heading right={<Muted>{t("{count} of {total} checked in today", { count: today, total: feel.length })}</Muted>}>{t("How the squad feels")}</Heading>
          <Group>
            {feel
              .filter((row) => row.checks.length)
              .sort((a, b) => average(a.checks[0]) - average(b.checks[0]))
              .slice(0, 5)
              .map((row, index) => {
                const avg = average(row.checks[0]);
                const low = row.signal && (row.signal.lower || row.signal.low.length > 0);
                return (
                  <GroupRow key={row.id} first={index === 0} onPress={() => onPlayer(row.id)}>
                    <Avatar name={row.name} size={36} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{row.name}</Text>
                      {row.message?.note ? <Muted>“{row.message.note}”</Muted> : <Muted>{row.checks[0].day}</Muted>}
                    </View>
                    <Text style={{ fontSize: 16, fontWeight: "900", color: low ? c.error : c.green }}>{avg.toFixed(1)}</Text>
                  </GroupRow>
                );
              })}
          </Group>
          <Muted>{t("Only players who share their daily check-in with the staff. Each one is compared with his own usual level.")}</Muted>
        </>
      )}

      <Heading>{t(challenge.title)}</Heading>
      {challenge.leaders.length === 0 ? (
        <Muted>{t("No sessions yet this week.")}</Muted>
      ) : (
        <Group>
          {challenge.leaders.map((leader, index) => (
            <GroupRow key={leader.id} first={index === 0} onPress={() => onPlayer(leader.id)}>
              <Text style={{ width: 22, fontSize: 15, fontWeight: "900", color: index === 0 ? "#9a7200" : c.muted }}>{index + 1}</Text>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: c.ink }}>{leader.name}</Text>
              <Text style={{ fontSize: 15, fontWeight: "900", color: c.ink }}>
                {leader.value} {challenge.unit}
              </Text>
            </GroupRow>
          ))}
        </Group>
      )}

      {inForm.length > 0 && (
        <>
          <Heading>{t("In form")}</Heading>
          <Group>
            {inForm.map(({ player, score }, index) => (
              <GroupRow key={player.id} first={index === 0} onPress={() => onPlayer(player.id)}>
                <Avatar name={player.full_name} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{player.full_name ?? t("Player")}</Text>
                  <Muted>{[player.position ? t(player.position) : null, ageGroupLabel(player.date_of_birth, now)].filter(Boolean).join(" · ") || t("Profile incomplete")}</Muted>
                </View>
                <Text style={{ fontSize: 20, fontWeight: "900", color: c.green }}>{Math.round(score)}</Text>
              </GroupRow>
            ))}
          </Group>
          <Muted>{t("Score over each player's last three sessions.")}</Muted>
        </>
      )}

      <PopMenu visible={menu === "quick"} side="right" items={quick} onClose={() => setMenu(null)} />
      <PopMenu visible={menu === "account"} side="left" items={account} onClose={() => setMenu(null)} />
    </Page>
  );
}
