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
import ScoutApp from "./src/screens/scout/ScoutApp";
import Improve from "./src/screens/Improve";
import MatchDay from "./src/screens/MatchDay";
import { loadTeam, type Team } from "./src/team";
import Profile, { type ProfileStart } from "./src/screens/Profile";
import { TabBar, TabBarVisibility, type Tab, type TabItem } from "./src/nav";
import TeamHome, { type TeamAction } from "./src/screens/team/TeamHome";
import Squad from "./src/screens/team/Squad";
import Training from "./src/screens/team/Training";
import { loadClub, loadSquadFeel, type ClubContext, type SquadFeel } from "./src/club";
import { t } from "./src/i18n";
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
  const [improveOpen, setImproveOpen] = useState(false);
  const [matchDayOpen, setMatchDayOpen] = useState(false);
  const [dateOfBirth, setDateOfBirth] = useState<string | null>(null);
  const [openSession, setOpenSession] = useState<number | null>(null);
  const [club, setClub] = useState<string | null>(null);
  const [profileStart, setProfileStart] = useState<ProfileStart | null>(null);
  const [barHidden, setBarHidden] = useState(false);
  // Trainer mode (club owner or staff): the squad, how it feels, and the open player.
  const [clubContext, setClubContext] = useState<ClubContext | null>(null);
  const [clubError, setClubError] = useState("");
  const [feel, setFeel] = useState<SquadFeel[]>([]);
  const [squadOpen, setSquadOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [teamStart, setTeamStart] = useState<{ mode: "read" | "start" | "stop"; n: number } | null>(null);
  const isClub = role === "club";

  const refreshClub = useCallback(() => {
    loadClub()
      .then((context) => {
        setClubContext(context);
        setClubError("");
        loadSquadFeel(context).then(setFeel);
      })
      .catch((e) => setClubError(t(e instanceof Error ? e.message : String(e))));
  }, []);

  useEffect(() => {
    if (isClub) refreshClub();
  }, [isClub, refreshClub]);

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
      .select("full_name, role, date_of_birth")
      .eq("id", session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        setName((data?.full_name as string | undefined) ?? "");
        setDateOfBirth((data?.date_of_birth as string | null | undefined) ?? null);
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
    setImproveOpen(false);
    setMatchDayOpen(false);
    setProfileStart(null);
    setSquadOpen(null);
    setAdding(false);
    setTeamStart(null);
    setTab(next);
  }

  function onTeamAction(action: TeamAction) {
    if (action === "vests" || action === "startAll" || action === "stopAll") {
      goTab("vest");
      setTeamStart({ mode: action === "startAll" ? "start" : action === "stopAll" ? "stop" : "read", n: Date.now() });
    }
    else if (action === "linkVest") goTab("vest");
    else if (action === "add") {
      goTab("squad");
      setAdding(true);
    } else if (action === "training") goTab("training");
    else if (action === "squad") goTab("squad");
    else if (action === "settings") goTab("profile");
    else supabase.auth.signOut();
  }

  const tabItems: TabItem[] = isClub
    ? [
        { id: "home", icon: "home", label: t("Home") },
        { id: "squad", icon: "squad", label: t("Squad") },
        { id: "training", icon: "whistle", label: t("Training") },
        { id: "profile", icon: "profile", label: t("Profile") },
      ]
    : [
        { id: "home", icon: "home", label: t("Home") },
        { id: "stats", icon: "stats", label: t("Statistics") },
        { id: "awards", icon: "awards", label: t("Awards") },
        { id: "profile", icon: "profile", label: t("Profile") },
      ];

  function onAction(action: HomeAction) {
    if (action === "vest" || action === "record") {
      goTab("vest");
      // Straight into my vest when it is linked (start, stop and read are there).
      if (myVest) setOpenMine((n) => n + 1);
    } else if (action === "checkin") setCheckIn(true);
    else if (action === "improve") setImproveOpen(true);
    else if (action === "matchday") setMatchDayOpen(true);
    else if (action === "awards") goTab("awards");
    else if (action === "passport") Linking.openURL(`${SITE_URL}/player/profile`);
    else if (action === "signout") supabase.auth.signOut();
    else {
      goTab("profile");
      setProfileStart({ part: action === "field" ? "newField" : action === "fields" ? "fields" : "settings", n: Date.now() });
    }
  }

  // Scouts get their own app: Radar, Find players, My players and the shadow team.
  if (role === "scout") {
    return <ScoutApp userId={session.user.id} name={name} email={session.user.email ?? ""} role={role} onName={setName} />;
  }

  return (
    <TabBarVisibility.Provider value={setBarHidden}>
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {openSession !== null && (
          <SessionDetail id={openSession} userId={session.user.id} onBack={() => setOpenSession(null)} ownRows={rows} dateOfBirth={dateOfBirth} />
        )}
        {openSession === null && tab === "home" && checkIn && <CheckIn userId={session.user.id} onBack={() => setCheckIn(false)} />}
        {openSession === null && tab === "home" && !checkIn && improveOpen && <Improve rows={rows} dateOfBirth={dateOfBirth} onBack={() => setImproveOpen(false)} />}
        {openSession === null && tab === "home" && !checkIn && !improveOpen && matchDayOpen && (
          <MatchDay
            onBack={() => setMatchDayOpen(false)}
            onVest={() => {
              setMatchDayOpen(false);
              onAction("vest");
            }}
          />
        )}
        {openSession === null && tab === "home" && isClub && (
          <TeamHome
            name={name.split(" ")[0]}
            context={clubContext}
            feel={feel}
            error={clubError}
            onPlayer={(id) => {
              goTab("squad");
              setSquadOpen(id);
            }}
            onAction={onTeamAction}
          />
        )}
        {openSession === null && tab === "squad" && (
          <Squad context={clubContext} feel={feel} open={squadOpen} onOpen={setSquadOpen} onSession={setOpenSession} adding={adding} onAdding={setAdding} />
        )}
        {openSession === null && tab === "training" && (
          <Training
            context={clubContext}
            onPlayer={(id) => {
              goTab("squad");
              setSquadOpen(id);
            }}
            onChanged={refreshClub}
          />
        )}
        {openSession === null && tab === "home" && !isClub && !checkIn && !improveOpen && !matchDayOpen && (
          <Home
            isPlayer={role === "player"}
            name={name.split(" ")[0]}
            fullName={name}
            club={team?.clubName ?? club}
            myVest={myVest}
            rows={rows}
            dateOfBirth={dateOfBirth}
            onAction={onAction}
            onOpenSession={setOpenSession}
          />
        )}
        {openSession === null && tab === "vest" && <Vest
            myVest={myVest}
            onMyVest={setMyVest}
            onUploaded={() => {
              refresh();
              if (isClub) refreshClub();
            }}
            openMine={openMine}
            canUpload={role === "player"}
            team={team}
            onTeam={setTeam}
            teamStart={teamStart}
          />}
        {openSession === null && tab === "stats" && <Stats rows={rows} error={rowsError} onOpen={setOpenSession} dateOfBirth={dateOfBirth} />}
        {openSession === null && tab === "awards" && <Awards userId={session.user.id} rows={rows} error={rowsError} isPlayer={role === "player"} />}
        {openSession === null && tab === "profile" && <Profile userId={session.user.id} name={name} email={session.user.email ?? ""} role={role} onName={setName} start={profileStart} />}
      </View>
      {!barHidden && <TabBar tab={tab} onTab={goTab} items={tabItems} />}
    </View>
    </TabBarVisibility.Provider>
  );
}
