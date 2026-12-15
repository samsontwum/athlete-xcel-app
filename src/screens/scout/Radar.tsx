import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useTheme } from "../../theme";
import { Button, Card, Input, Muted, Page, Section, Title } from "../../ui";
import { formatDate, locale, t } from "../../i18n";
import { radarOf, type ScoutWorld } from "../../scout";
import { gainLabel, gainText } from "../../shared/risers";
import { SoftTile } from "../team/common";
import { Empty, PlayerRow } from "./parts";

/*
 * The scout's radar: what changed since the last visit. The same blocks
 * as on the scout home of the website.
 */
export default function Radar({
  world,
  error,
  onOpen,
  onSearch,
  onPlayers,
  onReload,
}: {
  world: ScoutWorld | null;
  error: string;
  onOpen: (id: string) => void;
  onSearch: (query: string) => void;
  onPlayers: () => void;
  onReload: () => void;
}) {
  const { c } = useTheme();
  const [query, setQuery] = useState("");
  const radar = useMemo(() => (world ? radarOf(world.players) : null), [world]);
  const today = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });

  return (
    <Page>
      <Text style={{ fontSize: 13, color: c.muted, marginTop: 4 }}>{today}</Text>
      <Title>{t("Today on your radar")}</Title>
      <Input
        value={query}
        onChangeText={setQuery}
        placeholder={t("Search a player, club or position")}
        returnKeyType="search"
        onSubmitEditing={() => onSearch(query)}
      />

      {!!error && (
        <Card>
          <Muted>{error}</Muted>
          <Button label={t("Try again")} onPress={onReload} secondary />
        </Card>
      )}
      {!world && !error && <Muted>{t("Loading…")}</Muted>}

      {world && !world.verified && (
        <Card>
          <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{t("Your scout account is being checked")}</Text>
          <Muted>{t("As soon as it is confirmed, you see players here. Players and their data are only shown to verified scouts.")}</Muted>
        </Card>
      )}

      {radar && world?.verified && (
        <>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <SoftTile value={String(radar.newMatches)} label={t("New confirmed matches this week")} tone="mint" />
            <SoftTile value={String(radar.following)} label={t("Players you follow")} tone="sun" onPress={onPlayers} />
          </View>

          <Section>{t("Fastest risers")}</Section>
          <Card style={{ paddingVertical: 4 }}>
            {radar.rising.length === 0 ? (
              <Empty>{t("No rising players yet. This fills up as clubs import matches.")}</Empty>
            ) : (
              radar.rising.map(({ player, riser }, index) => (
                <PlayerRow
                  key={player.profile.id}
                  first={index === 0}
                  player={player}
                  right={`${gainText(riser)}`}
                  meta={t(gainLabel(riser.metric))}
                  tone="green"
                  onPress={() => onOpen(player.profile.id)}
                />
              ))
            )}
          </Card>

          <Section>{t("Your players lately")}</Section>
          <Card style={{ paddingVertical: 4 }}>
            {radar.activity.length === 0 ? (
              <Empty>
                {radar.following
                  ? t("None of the players you follow played in the last two weeks.")
                  : t("Add players to your shortlist to follow their matches here.")}
              </Empty>
            ) : (
              radar.activity.map(({ player, match }, index) => (
                <PlayerRow
                  key={player.profile.id}
                  first={index === 0}
                  player={player}
                  meta={t("Played on {date}, {minutes} minutes", {
                    date: formatDate(match.match_date, { day: "numeric", month: "short" }),
                    minutes: match.minutes_played ?? "?",
                  })}
                  onPress={() => onOpen(player.profile.id)}
                />
              ))
            )}
          </Card>

          <Section>{t("Strong and not yet in your lists")}</Section>
          <Card style={{ paddingVertical: 4 }}>
            {radar.unseen.length === 0 ? (
              <Empty>{t("No new strong players right now. This fills up as clubs import matches.")}</Empty>
            ) : (
              radar.unseen.map((player, index) => (
                <PlayerRow
                  key={player.profile.id}
                  first={index === 0}
                  player={player}
                  right={String(player.scouting.performanceScore)}
                  onPress={() => onOpen(player.profile.id)}
                />
              ))
            )}
          </Card>

          <Section>{t("In your lists and dropping")}</Section>
          <Card style={{ paddingVertical: 4 }}>
            {radar.dropping.length === 0 ? (
              <Empty>{t("Nobody in your lists is dropping.")}</Empty>
            ) : (
              radar.dropping.map((player, index) => (
                <PlayerRow
                  key={player.profile.id}
                  first={index === 0}
                  player={player}
                  right={String(Math.round(player.scouting.development.performanceChange))}
                  tone="gold"
                  onPress={() => onOpen(player.profile.id)}
                />
              ))
            )}
          </Card>
          <Muted>{t("Trusted sessions only. Players under 13 are never ranked.")}</Muted>
        </>
      )}
    </Page>
  );
}
