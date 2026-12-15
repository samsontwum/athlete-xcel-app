import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { TabBar, TabBarVisibility, type Tab, type TabItem } from "../../nav";
import { t } from "../../i18n";
import { loadScoutWorld, type Decision, type ScoutWorld } from "../../scout";
import Profile from "../Profile";
import Radar from "./Radar";
import Search from "./Search";
import MyPlayers from "./MyPlayers";
import PlayerCard from "./PlayerCard";
import Shadow from "./Shadow";

/*
 * The app for a scout: Radar, Find players, My players and Profile, and
 * the shadow team on the round button where players have their vest.
 * The same three places as on the website; the full report opens there.
 */
export default function ScoutApp({
  userId,
  name,
  email,
  role,
  onName,
}: {
  userId: string;
  name: string;
  email: string;
  role: string | null;
  onName: (name: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("home");
  const [world, setWorld] = useState<ScoutWorld | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [barHidden, setBarHidden] = useState(false);

  const reload = useCallback(() => {
    setError("");
    loadScoutWorld()
      .then(setWorld)
      .catch(() => setError(t("We couldn't load the players. Check your internet connection.")));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  function goTab(next: Tab) {
    setOpen(null);
    if (next === "home" && tab !== "home") reload();
    setTab(next);
  }

  // Keep the list up to date after a decision, without loading everything again.
  function saved(playerId: string, decision: Decision | null, notes: string) {
    setWorld((current) =>
      current
        ? {
            ...current,
            players: current.players.map((player) =>
              player.profile.id === playerId ? { ...player, decision, notes, updated: new Date().toISOString() } : player
            ),
          }
        : current
    );
  }

  const items: TabItem[] = [
    { id: "home", icon: "radar", label: t("Radar") },
    { id: "search", icon: "search", label: t("Find") },
    { id: "players", icon: "star", label: t("My players") },
    { id: "profile", icon: "profile", label: t("Profile") },
  ];
  const shadowAction: TabItem = { id: "shadow", icon: "pitch", label: "Shadow team" };
  const player = open ? (world?.players.find((item) => item.profile.id === open) ?? null) : null;

  return (
    <TabBarVisibility.Provider value={setBarHidden}>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          {player && world ? (
            <PlayerCard
              key={player.profile.id}
              player={player}
              userId={world.userId}
              onBack={() => setOpen(null)}
              onSaved={(decision, notes) => saved(player.profile.id, decision, notes)}
            />
          ) : (
            <>
              {tab === "home" && (
                <Radar
                  world={world}
                  error={error}
                  onOpen={setOpen}
                  onReload={reload}
                  onPlayers={() => goTab("players")}
                  onSearch={(text) => {
                    setQuery(text);
                    goTab("search");
                  }}
                />
              )}
              {tab === "search" && <Search world={world} query={query} onQuery={setQuery} onOpen={setOpen} />}
              {tab === "players" && <MyPlayers world={world} onOpen={setOpen} />}
              {tab === "shadow" && <Shadow onOpen={setOpen} />}
              {tab === "profile" && <Profile userId={userId} name={name} email={email} role={role} onName={onName} start={null} />}
            </>
          )}
        </View>
        {!barHidden && <TabBar tab={tab} onTab={goTab} items={items} action={shadowAction} />}
      </View>
    </TabBarVisibility.Provider>
  );
}
