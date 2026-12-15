import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { useTheme } from "../../theme";
import { Button, Card, Input, Label, Muted, Page, Section, Title } from "../../ui";
import { t } from "../../i18n";
import { supabase } from "../../supabase";
import {
  MAX_SHADOW_TEAMS,
  SHADOW_SLOTS,
  SLOT_LAYOUT,
  initials,
  parseShadowPlayers,
  parseShadowTeams,
  shadowTeamProfile,
  type ShadowPlayer,
  type ShadowSlot,
  type ShadowTeam,
} from "../../shared/shadowTeam";
import { Chips, Empty } from "./parts";

/*
 * Shadow team: the scout's ideal eleven in a 4-3-3, the same teams as on
 * the website (database functions my_shadow_teams, set_shadow_slot, ...).
 * A player only sees in how many shadow teams he is, never whose.
 *
 * Part of Scout Pro once plans exist; free during the pilot.
 */

const one = (value: number | null) => (value === null ? "–" : value.toFixed(1).replace(".", ","));

export default function Shadow({ onOpen }: { onOpen: (id: string) => void }) {
  const { c } = useTheme();
  const [teams, setTeams] = useState<ShadowTeam[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [slot, setSlot] = useState<ShadowSlot | null>(null);
  const [search, setSearch] = useState("");
  const [candidates, setCandidates] = useState<ShadowPlayer[]>([]);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (selectId?: string) => {
    const { data, error: rpcError } = await supabase.rpc("my_shadow_teams");
    if (rpcError) {
      setError(t("We couldn't load your shadow teams."));
      setTeams([]);
      return;
    }
    const parsed = parseShadowTeams(data);
    setTeams(parsed);
    setActiveId((current) => {
      const wanted = selectId ?? current;
      return wanted && parsed.some((team) => team.id === wanted) ? wanted : (parsed[0]?.id ?? null);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Candidates for the chosen position: your shortlist, or a name search.
  useEffect(() => {
    if (!slot) return;
    let cancelled = false;
    const term = search.trim();
    const timer = setTimeout(async () => {
      if (term.length === 1) return setCandidates([]);
      const { data } = await supabase.rpc("shadow_candidates", { search: term || null });
      if (!cancelled) setCandidates(parseShadowPlayers(data));
    }, term ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, slot]);

  const team = teams?.find((item) => item.id === activeId) ?? null;

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, after: () => Promise<void>) {
    setBusy(true);
    setError("");
    const { error: rpcError } = await action();
    if (rpcError) setError(t(rpcError.message || "Something went wrong. Try again."));
    else await after();
    setBusy(false);
  }

  async function create() {
    setBusy(true);
    setError("");
    const { data, error: rpcError } = await supabase.rpc("create_shadow_team", { team_name: newName.trim() || t("My shadow team") });
    if (rpcError) setError(t(rpcError.message));
    else {
      setNewName("");
      await load(typeof data === "string" ? data : undefined);
    }
    setBusy(false);
  }

  function pick(player: ShadowPlayer | null) {
    if (!team || !slot) return;
    run(
      () => supabase.rpc("set_shadow_slot", { team: team.id, slot, player: player?.id ?? null }),
      async () => {
        await load(team.id);
        setSlot(null);
        setSearch("");
      }
    );
  }

  function remove() {
    if (!team) return;
    Alert.alert(t("Delete this shadow team?"), team.name, [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Delete"),
        style: "destructive",
        onPress: () => run(() => supabase.rpc("delete_shadow_team", { team: team.id }), () => load()),
      },
    ]);
  }

  if (teams === null) {
    return (
      <Page>
        <Title>{t("Shadow team")}</Title>
        <Muted>{t("Loading…")}</Muted>
      </Page>
    );
  }

  const profile = team ? shadowTeamProfile(team) : null;
  const current = team && slot ? (team.slots[slot] ?? null) : null;

  return (
    <Page>
      <Title>{t("Shadow team")}</Title>
      <Muted>{t("Tap a position and pick a player. Players only see in how many shadow teams they are, never whose.")}</Muted>

      {teams.length > 1 && (
        <Chips options={teams.map((item) => ({ value: item.id, label: item.name }))} value={activeId ?? ""} onChange={(id) => { setActiveId(id); setSlot(null); }} />
      )}

      {!!error && <Text style={{ color: c.gold, fontWeight: "700" }}>{error}</Text>}

      {team ? (
        <>
          <Pitch team={team} selected={slot} onPick={(key) => { setSlot(key); setSearch(""); }} />
          {profile && (
            <Text style={{ fontSize: 13, color: c.muted, textAlign: "center" }}>
              {t("{filled} of 11 places", { filled: profile.filled })} · {t("top speed {value} km/h", { value: one(profile.topSpeed) })} ·{" "}
              {t("age {value}", { value: profile.age === null ? "–" : Math.round(profile.age) })}
            </Text>
          )}

          {slot && (
            <Card>
              <Label>{t(SLOT_LAYOUT[slot].label)}</Label>
              {current && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Pressable onPress={() => onOpen(current.id)} style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: c.ink }}>{current.name}</Text>
                    <Text style={{ fontSize: 12, color: c.muted }}>{[current.club, current.position].filter(Boolean).join(" · ")}</Text>
                  </Pressable>
                  <Pressable onPress={() => pick(null)} disabled={busy} hitSlop={8}>
                    <Text style={{ color: c.muted, fontWeight: "700" }}>{t("Empty")}</Text>
                  </Pressable>
                </View>
              )}
              <Input value={search} onChangeText={setSearch} placeholder={t("Search a player by name")} autoCorrect={false} />
              {!search.trim() && <Muted>{t("Your shortlist first. Type a name to search all players.")}</Muted>}
              {candidates.length === 0 ? (
                <Empty>{t("No players found.")}</Empty>
              ) : (
                candidates.slice(0, 20).map((player) => (
                  <Pressable
                    key={player.id}
                    onPress={() => pick(player)}
                    disabled={busy}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: c.ink }}>{player.name}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted }}>
                        {[player.position, player.club, player.age !== null ? t("{age} years", { age: player.age }) : null].filter(Boolean).join(" · ")}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: c.green }}>{t("Pick")}</Text>
                  </Pressable>
                ))
              )}
              <Pressable onPress={() => setSlot(null)} style={{ alignSelf: "center", padding: 6 }}>
                <Text style={{ color: c.muted, fontWeight: "700" }}>{t("Close")}</Text>
              </Pressable>
            </Card>
          )}

          <Pressable onPress={remove} disabled={busy} style={{ alignSelf: "center", padding: 6 }}>
            <Text style={{ color: c.muted, fontWeight: "700" }}>{t("Delete this shadow team")}</Text>
          </Pressable>
        </>
      ) : (
        <Card>
          <Empty>{t("No shadow team yet. Give it a name and start.")}</Empty>
        </Card>
      )}

      {teams.length < MAX_SHADOW_TEAMS && (
        <>
          <Section>{t("New shadow team")}</Section>
          <Input value={newName} onChangeText={setNewName} placeholder={t("For example: U17 wingers")} maxLength={60} />
          <Button label={t("New shadow team")} onPress={create} disabled={busy} secondary={!!team} />
        </>
      )}
      <Muted>{t("At most {count} shadow teams.", { count: MAX_SHADOW_TEAMS })}</Muted>
    </Page>
  );
}

/* The pitch upright: own goal at the bottom, attacking upwards. */
function Pitch({ team, selected, onPick }: { team: ShadowTeam; selected: ShadowSlot | null; onPick: (slot: ShadowSlot) => void }) {
  const line = "rgba(255,255,255,0.35)";
  return (
    <View style={{ alignSelf: "center", width: "100%", maxWidth: 360, aspectRatio: 0.68 }}>
      <Svg width="100%" height="100%" viewBox="0 0 100 147" style={{ position: "absolute" }}>
        <Rect x={0} y={0} width={100} height={147} rx={6} fill="#0b7a44" />
        <Rect x={4} y={4} width={92} height={139} rx={2} fill="none" stroke={line} strokeWidth={0.8} />
        <Line x1={4} y1={73.5} x2={96} y2={73.5} stroke={line} strokeWidth={0.8} />
        <Circle cx={50} cy={73.5} r={11} fill="none" stroke={line} strokeWidth={0.8} />
        <Rect x={26} y={4} width={48} height={18} fill="none" stroke={line} strokeWidth={0.8} />
        <Rect x={26} y={125} width={48} height={18} fill="none" stroke={line} strokeWidth={0.8} />
      </Svg>
      {SHADOW_SLOTS.map((key) => {
        const place = SLOT_LAYOUT[key];
        const player = team.slots[key];
        const on = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => onPick(key)}
            accessibilityRole="button"
            accessibilityLabel={player ? `${t(place.label)}: ${player.name}` : t(place.label)}
            style={{ position: "absolute", left: `${place.y}%`, top: `${100 - place.x}%`, width: 70, marginLeft: -35, marginTop: -22, alignItems: "center" }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: player ? "#ffffff" : "rgba(255,255,255,0.18)",
                borderWidth: on ? 3 : 1,
                borderColor: on ? "#f2c230" : "rgba(255,255,255,0.7)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: "900", color: player ? "#0b7a44" : "#ffffff" }}>{player ? initials(player.name) : place.short}</Text>
            </View>
            <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 10, fontWeight: "800", color: "#ffffff" }}>
              {player ? player.name.split(" ").slice(-1)[0] : place.short}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
