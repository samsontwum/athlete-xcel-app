import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./src/supabase";
import { ThemeProvider, useTheme } from "./src/theme";
import { loadMyVest, type MyVest } from "./src/myVest";
import { loadMySessions, type SessionRow } from "./src/sessions";
import Start from "./src/screens/Start";
import Login from "./src/screens/Login";
import Home from "./src/screens/Home";
import Vest from "./src/screens/Vest";
import Stats from "./src/screens/Stats";
import Awards from "./src/screens/Awards";
import SessionDetail from "./src/screens/SessionDetail";
import { loadTeam, type Team } from "./src/team";
import Profile from "./src/screens/Profile";
import CheckIn from "./src/screens/CheckIn";
import { t } from "./src/i18n";

/*
 * ATHLETE-XCEL app: the player side of the platform. Start screen and
 * sign in, then five tabs: Home, Vest, Statistics, Awards and Profile.
 */
export default function App() {
  return (
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  );
}

function Root() {
  const { c, dark } = useTheme();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
      <StatusBar style={dark ? "light" : "dark"} />
      {session === undefined ? (
        <ActivityIndicator color={c.green} style={{ marginTop: 80 }} />
      ) : session ? (
        <SignedIn session={session} />
      ) : signingIn ? (
        <Login onBack={() => setSigningIn(false)} />
      ) : (
        <Start onSignIn={() => setSigningIn(true)} />
      )}
    </SafeAreaView>
  );
}

type Tab = "home" | "vest" | "stats" | "awards" | "profile";

function SignedIn({ session }: { session: Session }) {
  const { c } = useTheme();
  const [tab, setTab] = useState<Tab>("home");
  const [name, setName] = useState("");
  const [role, setRole] = useState<string | null>(null);
  // Trainer mode: the club of a coach (owner or staff); null for players.
  const [team, setTeam] = useState<Team | null>(null);
  const [myVest, setMyVest] = useState<MyVest | null>(null);
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [rowsError, setRowsError] = useState("");
  const [openMine, setOpenMine] = useState(0);
  const [checkIn, setCheckIn] = useState(false);
  const [openSession, setOpenSession] = useState<number | null>(null);

  const refresh = useCallback(() => {
    loadMySessions(session.user.id)
      .then((list) => {
        setRows(list);
        setRowsError("");
      })
      .catch((e) => setRowsError(e instanceof Error ? e.message : String(e)));
  }, [session.user.id]);

  useEffect(() => {
    loadMyVest().then(setMyVest);
    refresh();
    supabase
      .from("profiles")
      .select("full_name, role")
      .eq("id", session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        setName((data?.full_name as string | undefined) ?? "");
        const nextRole = (data?.role as string | undefined) ?? null;
        setRole(nextRole);
        if (nextRole === "club") loadTeam(session.user.id).then(setTeam).catch(() => setTeam(null));
      });
  }, [session.user.id, refresh]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "home", label: t("Home") },
    { id: "vest", label: t("Vest") },
    { id: "stats", label: t("Statistics") },
    { id: "awards", label: t("Awards") },
    { id: "profile", label: t("Profile") },
  ];

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {openSession !== null && <SessionDetail id={openSession} userId={session.user.id} onBack={() => setOpenSession(null)} />}
        {openSession === null && tab === "home" && checkIn && <CheckIn userId={session.user.id} onBack={() => setCheckIn(false)} />}
        {openSession === null && tab === "home" && !checkIn && (
          <Home
            isPlayer={role === "player"}
            onCheckIn={() => setCheckIn(true)}
            name={name.split(" ")[0]}
            myVest={myVest}
            rows={rows}
            onReadVest={() => {
              setOpenMine((n) => n + 1);
              setTab("vest");
            }}
            onFindVest={() => setTab("vest")}
            onOpenSession={setOpenSession}
          />
        )}
        {openSession === null && tab === "vest" && <Vest myVest={myVest} onMyVest={setMyVest} onUploaded={refresh} openMine={openMine} canUpload={role === "player"} team={team} onTeam={setTeam} />}
        {openSession === null && tab === "stats" && <Stats rows={rows} error={rowsError} onOpen={setOpenSession} />}
        {openSession === null && tab === "awards" && <Awards userId={session.user.id} rows={rows} error={rowsError} isPlayer={role === "player"} />}
        {openSession === null && tab === "profile" && <Profile userId={session.user.id} name={name} email={session.user.email ?? ""} role={role} onName={setName} />}
      </View>
      <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.card }}>
        {tabs.map((item) => {
          const on = item.id === tab;
          return (
            <Pressable key={item.id} onPress={() => {
                setOpenMine(0);
                setOpenSession(null);
                setTab(item.id);
              }} style={{ flex: 1, alignItems: "center", paddingTop: 10, paddingBottom: 8 }}>
              <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: on ? c.green : "transparent", marginBottom: 6 }} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 12, fontWeight: on ? "900" : "600", color: on ? c.green : c.muted, paddingHorizontal: 2 }}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
