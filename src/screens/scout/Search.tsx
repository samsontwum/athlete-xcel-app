import { useMemo, useState } from "react";
import { Text } from "react-native";
import { useTheme } from "../../theme";
import { Card, Input, Label, Muted, Page, Section, Title } from "../../ui";
import { t } from "../../i18n";
import { searchPlayers, type AgeFilter, type ScoutPlayer, type ScoutWorld, type SortBy } from "../../scout";
import { discoveryScore } from "../../shared/scoutingEngine";
import { Chips, Empty, PlayerRow } from "./parts";

/*
 * Find players: one list, four ways to sort it, the same as on the
 * website. Players under 13 are never ranked: only found by name or club.
 */

const POSITIONS = ["All", "Goalkeeper", "Centre Back", "Full Back", "Midfielder", "Winger", "Forward"];
const SORTS: { value: SortBy; label: string; note: string }[] = [
  { value: "fit", label: "Best fit", note: "The scout score: level, development and availability together." },
  { value: "score", label: "Highest score", note: "The performance score, compared with the player's own age group. Players with fewer than 3 matches come last." },
  { value: "progress", label: "Most progress", note: "Who improved the most: the recent matches against the matches before." },
  { value: "hidden", label: "Hidden talent", note: "Strong numbers and progress, and not yet in your lists." },
];
const AGES: AgeFilter[] = ["All", "13-16", "17-21", "22+"];

function rightValue(player: ScoutPlayer, sort: SortBy) {
  if (sort === "progress") {
    const change = Math.round(player.scouting.development.performanceChange);
    return player.scouting.development.previous ? `${change > 0 ? "+" : ""}${change}` : "–";
  }
  if (sort === "hidden") return String(discoveryScore(player.scouting.development));
  if (sort === "fit") return String(Math.round(player.scouting.scoutScore));
  return String(player.scouting.performanceScore);
}

export default function Search({
  world,
  query,
  onQuery,
  onOpen,
}: {
  world: ScoutWorld | null;
  query: string;
  onQuery: (query: string) => void;
  onOpen: (id: string) => void;
}) {
  const { c } = useTheme();
  const [position, setPosition] = useState("All");
  const [age, setAge] = useState<AgeFilter>("All");
  const [sort, setSort] = useState<SortBy>("fit");
  const result = useMemo(
    () => (world ? searchPlayers(world.players, { query, position, age, sort }) : { ranked: [], young: [] }),
    [world, query, position, age, sort]
  );
  const shown = result.ranked.slice(0, 60);

  return (
    <Page>
      <Title>{t("Find players")}</Title>
      <Input value={query} onChangeText={onQuery} placeholder={t("Player, club, nationality...")} returnKeyType="search" autoCorrect={false} />

      <Label>{t("Sort by")}</Label>
      <Chips options={SORTS.map((item) => ({ value: item.value, label: t(item.label) }))} value={sort} onChange={setSort} />
      <Muted>{t(SORTS.find((item) => item.value === sort)?.note ?? "")}</Muted>

      <Label>{t("Position")}</Label>
      <Chips options={POSITIONS.map((value) => ({ value, label: value === "All" ? t("All positions") : t(value) }))} value={position} onChange={setPosition} />

      <Label>{t("Age")}</Label>
      <Chips
        options={AGES.map((value) => ({
          value,
          label: value === "All" ? t("All ages") : value === "22+" ? t("22 and older") : t("{range} years", { range: value.replace("-", "–") }),
        }))}
        value={age}
        onChange={setAge}
      />

      <Section>{t("{count} players", { count: result.ranked.length })}</Section>
      {!world ? (
        <Muted>{t("Loading…")}</Muted>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {shown.length === 0 ? (
            <Empty>{t("No players match this search.")}</Empty>
          ) : (
            shown.map((player, index) => (
              <PlayerRow
                key={player.profile.id}
                first={index === 0}
                player={player}
                right={rightValue(player, sort)}
                tone={sort === "progress" && player.scouting.development.performanceChange < 0 ? "gold" : undefined}
                onPress={() => onOpen(player.profile.id)}
              />
            ))
          )}
        </Card>
      )}
      {result.ranked.length > shown.length && <Muted>{t("Showing the first {count}. Narrow your search to see more.", { count: shown.length })}</Muted>}

      {result.young.length > 0 && (
        <>
          <Section>{t("Players under 13")}</Section>
          <Muted>{t("Found by name or club. Players under 13 are never ranked or compared.")}</Muted>
          <Card style={{ paddingVertical: 4 }}>
            {result.young.map((player, index) => (
              <PlayerRow key={player.profile.id} first={index === 0} player={player} onPress={() => onOpen(player.profile.id)} />
            ))}
          </Card>
        </>
      )}
      <Text style={{ fontSize: 12, color: c.muted }}>{t("Trusted sessions only. Players under 13 are never ranked.")}</Text>
    </Page>
  );
}
