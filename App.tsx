import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, SafeAreaView, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { SITE_URL, supabase } from "./src/supabase";
import { ThemeProvider, useTheme } from "./src/theme";
import { loadMyVest, type MyVest } from "./src/myVest";
import { loadMySessions, type SessionRow } from "./src/sessions";
import Start from "./src/screens/Start";
import Login from "./src/screens/Login";
import Home, { type HomeAction } from "./src/screens/Home";
import Vest from "./src/screens/Vest";
import Stats from "./src/screens/Stats";
import Awards from "./src/screens/Awards";
import SessionDetail from "./src/screens/SessionDetail";
import { loadTeam, type Team } from "./src/team";
import Profile, { type ProfileStart } from "./src/screens/Profile";
import { TabBar, TabBarVisibility, type Tab } from "./src/nav";
import CheckIn from "./src/screens/CheckIn";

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

function SignedIn({ session }: { session: Session }) {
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
  const [club, setClub] = useState<string | null>(null);
  const [profileStart, setProfileStart] = useState<ProfileStart | null>(null);
  const [barHidden, setBarHidden] = useState(false);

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
    // The club a player belongs to, for the account menu.
    supabase
      .from("club_members")
      .select("clubs(name)")
      .eq("user_id", session.user.id)
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        const clubs = (data as { clubs: { name: string } | { name: string }[] | null } | null)?.clubs;
        setClub(Array.isArray(clubs) ? (clubs[0]?.name ?? null) : (clubs?.name ?? null));
      });
  }, [session.user.id, refresh]);

  function goTab(next: Tab) {
    setOpenMine(0);
    setOpenSession(null);
    setCheckIn(false);
    setProfileStart(null);
    setTab(next);
  }

  function onAction(action: HomeAction) {
    if (action === "vest" || action === "record") {
      goTab("vest");
      // Straight into my vest when it is linked (start, stop and read are there).
      if (myVest) setOpenMine((n) => n + 1);
    } else if (action === "checkin") setCheckIn(true);
    else if (action === "awards") goTab("awards");
    else if (action === "passport") Linking.openURL(`${SITE_URL}/player/profile`);
    else if (action === "signout") supabase.auth.signOut();
    else {
      goTab("profile");
      setProfileStart({ part: action === "field" ? "newField" : action === "fields" ? "fields" : "settings", n: Date.now() });
    }
  }

  return (
    <TabBarVisibility.Provider value={setBarHidden}>
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {openSession !== null && <SessionDetail id={openSession} userId={session.user.id} onBack={() => setOpenSession(null)} />}
        {openSession === null && tab === "home" && checkIn && <CheckIn userId={session.user.id} onBack={() => setCheckIn(false)} />}
        {openSession === null && tab === "home" && !checkIn && (
          <Home
            isPlayer={role === "player"}
            name={name.split(" ")[0]}
            fullName={name}
            club={team?.clubName ?? club}
            myVest={myVest}
            rows={rows}
            onAction={onAction}
            onOpenSession={setOpenSession}
          />
        )}
        {openSession === null && tab === "vest" && <Vest myVest={myVest} onMyVest={setMyVest} onUploaded={refresh} openMine={openMine} canUpload={role === "player"} team={team} onTeam={setTeam} />}
        {openSession === null && tab === "stats" && <Stats rows={rows} error={rowsError} onOpen={setOpenSession} />}
        {openSession === null && tab === "awards" && <Awards userId={session.user.id} rows={rows} error={rowsError} isPlayer={role === "player"} />}
        {openSession === null && tab === "profile" && <Profile userId={session.user.id} name={name} email={session.user.email ?? ""} role={role} onName={setName} start={profileStart} />}
      </View>
      {!barHidden && <TabBar tab={tab} onTab={goTab} />}
    </View>
    </TabBarVisibility.Provider>
  );
}
