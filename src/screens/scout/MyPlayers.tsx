import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "../../theme";
import { Card, Input, Muted, Page, Title } from "../../ui";
import { t } from "../../i18n";
import type { Decision, ScoutWorld } from "../../scout";
import { Avatar } from "../team/common";
import { Chips, DecisionPill, Empty, playerMeta } from "./parts";

/*
 * My players: every player the scout judged (shortlist, watching or
 * passed), with the score, the trend and the notes. Passed players stay
 * visible. The export to Excel is on the website.
 */
type Filter = Decision | "all";

export default function MyPlayers({ world, onOpen }: { world: ScoutWorld | null; onOpen: (id: string) => void }) {
  const { c } = useTheme();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const judged = useMemo(
    () => (world?.players ?? []).filter((player) => player.decision).sort((a, b) => String(b.updated).localeCompare(String(a.updated))),
    [world]
  );
  const term = query.trim().toLowerCase();
  const visible = judged.filter(
    (player) =>
      (filter === "all" || player.decision === filter) &&
      (!term || `${player.profile.full_name ?? ""} ${player.profile.current_club ?? ""} ${player.notes}`.toLowerCase().includes(term))
  );
  const count = (decision: Decision) => judged.filter((player) => player.decision === decision).length;

  return (
    <Page>
      <Title>{t("My players")}</Title>
      <Muted>{t("Every player you judged, with your decision and notes.")}</Muted>
      <Chips
        options={[
          { value: "all" as Filter, label: t("All {count}", { count: judged.length }) },
          { value: "shortlist" as Filter, label: `${t("Shortlist")} ${count("shortlist")}` },
          { value: "monitor" as Filter, label: `${t("Watching")} ${count("monitor")}` },
          { value: "pass" as Filter, label: `${t("Passed")} ${count("pass")}` },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <Input value={query} onChangeText={setQuery} placeholder={t("Search name, club or notes")} autoCorrect={false} />
      {!world ? (
        <Muted>{t("Loading…")}</Muted>
      ) : judged.length === 0 ? (
        <Card>
          <Empty>{t("Open a player, choose shortlist, watch or pass, and add your notes. They all show up here.")}</Empty>
        </Card>
      ) : visible.length === 0 ? (
        <Empty>{t("No players match this filter.")}</Empty>
      ) : (
        visible.map((player) => {
          const trend = player.scouting.development.previous ? player.scouting.development.rankingDirection : null;
          return (
            <Card key={player.profile.id} onPress={() => onOpen(player.profile.id)}>
              <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <Avatar name={player.profile.full_name} size={40} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{player.profile.full_name ?? t("Unnamed player")}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted }}>
                    {playerMeta(player)}
                  </Text>
                  {player.decision && <DecisionPill decision={player.decision} />}
                  <Text numberOfLines={2} style={{ fontSize: 13, color: player.notes ? c.ink : c.muted, fontStyle: player.notes ? "normal" : "italic" }}>
                    {player.notes || t("No notes yet")}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 2 }}>
                  <Text style={{ fontSize: 20, fontWeight: "900", color: c.ink }}>
                    {player.age !== null && player.age < 13 ? "–" : player.scouting.matches ? player.scouting.performanceScore : "–"}
                  </Text>
                  {trend && (
                    <Text style={{ fontSize: 11, fontWeight: "800", color: trend === "Rising" ? c.green : trend === "Falling" ? c.gold : c.muted }}>
                      {t(trend === "Falling" ? "Declining" : trend)}
                    </Text>
                  )}
                </View>
              </View>
            </Card>
          );
        })
      )}
      <Pressable disabled style={{ paddingTop: 4 }}>
        <Muted>{t("Export to Excel: on the website, under My players.")}</Muted>
      </Pressable>
    </Page>
  );
}
