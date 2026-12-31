import { supabase, SITE_URL } from "./supabase";
import { clubLine, contextOfTeam, loadClubContext, type ClubContext } from "./shared/clubData";
import { loadWatch } from "./shared/training";
import { addDays, belgianDay, parseCheck, wellnessSignal, WELLNESS_COLUMNS, type WellnessCheck, type WellnessSignal } from "./shared/wellness";
import { lang, t } from "./i18n";

/*
 * Trainer mode: the club's squad and what the coach should look at,
 * worked out like the club home page of the website (app/club/page.tsx).
 * The database rules decide what a coach may see: only his own club, and
 * only his own team when the club invited him for a team.
 */
export type { ClubContext };
export { clubLine, contextOfTeam };
export const loadClub = loadClubContext;

const DAY = 24 * 3600 * 1000;

export type Attention = { kind: "load" | "quiet" | "feel" | "callups" | "profile"; title: string; text: string; ids: string[] };

export type SquadFeel = { id: string; name: string; signal: WellnessSignal | null; message: WellnessCheck | null; checks: WellnessCheck[] };

/** How the squad feels: players who share their daily check-in with the staff (lib/wellness). */
export async function loadSquadFeel(context: ClubContext): Promise<SquadFeel[]> {
  const ids = context.players.map((player) => player.id);
  if (!ids.length) return [];
  const today = belgianDay();
  const { data, error } = await supabase.from("wellness_checks").select(WELLNESS_COLUMNS).in("player_id", ids).gte("day", addDays(today, -35)).order("day", { ascending: false });
  if (error) return [];
  const checks = (data ?? []).map(parseCheck).filter(Boolean) as WellnessCheck[];
  const byPlayer = new Map<string, WellnessCheck[]>();
  for (const check of checks) byPlayer.set(check.playerId, [...(byPlayer.get(check.playerId) ?? []), check]);
  return context.players
    .filter((player) => byPlayer.has(player.id))
    .map((player) => {
      const own = byPlayer.get(player.id) ?? [];
      return {
        id: player.id,
        name: player.full_name ?? t("Player"),
        signal: wellnessSignal(own, today),
        message: own.find((check) => check.note && check.day >= addDays(today, -2)) ?? null,
        checks: own,
      };
    });
}

const names = (list: (string | null)[]) => {
  const clean = list.map((name) => name || t("Unnamed player"));
  return clean.length <= 3 ? clean.join(", ") : `${clean.slice(0, 3).join(", ")} ${t("+{count} more", { count: clean.length - 3 })}`;
};

/** Who needs attention, most urgent first. */
export async function attentionList(context: ClubContext, feel: SquadFeel[]): Promise<Attention[]> {
  const now = Date.now();
  const list: Attention[] = [];

  const flags = loadWatch(context.players, context.matches, now);
  if (flags.length)
    list.push({
      kind: "load",
      title: flags.length === 1 ? t("1 player built up fast") : t("{count} players built up fast", { count: flags.length }),
      text: t("At least 50% more running than a usual week: {names}.", { names: names(flags.map((flag) => flag.name)) }),
      ids: flags.map((flag) => flag.id),
    });

  const lowFeel = feel.filter((row) => row.signal && (row.signal.lower || row.signal.low.length > 0));
  if (lowFeel.length)
    list.push({
      kind: "feel",
      title: lowFeel.length === 1 ? t("1 player feels less good than usual") : t("{count} players feel less good than usual", { count: lowFeel.length }),
      text: t("From their daily check-in: {names}. Have a word before training.", { names: names(lowFeel.map((row) => row.name)) }),
      ids: lowFeel.map((row) => row.id),
    });

  const lastOf = (id: string) =>
    context.matches
      .filter((match) => match.player_id === id && match.match_date)
      .reduce<number | null>((latest, match) => Math.max(latest ?? 0, new Date(match.match_date as string).getTime()), null);
  const quiet = context.players.filter((player) => {
    const last = lastOf(player.id);
    return last === null || now - last > 21 * DAY;
  });
  if (quiet.length)
    list.push({
      kind: "quiet",
      title: quiet.length === 1 ? t("1 player without recent data") : t("{count} players without recent data", { count: quiet.length }),
      text: t("No match data in the last 3 weeks: {names}.", { names: names(quiet.map((player) => player.full_name)) }),
      ids: quiet.map((player) => player.id),
    });

  const { data: invitations } = await supabase.from("club_invitations").select("player_name, expires_at").eq("club_id", context.club.id).eq("status", "pending");
  const soon = (invitations ?? []).filter((invite) => {
    const left = new Date(invite.expires_at as string).getTime() - now;
    return left > 0 && left < 3 * DAY;
  });
  // Only the club, and a trainer for his own team, sends call-ups and changes profiles.
  if (context.manages && soon.length)
    list.push({
      kind: "callups",
      title: soon.length === 1 ? t("1 call-up expiring soon") : t("{count} call-ups expiring soon", { count: soon.length }),
      text: names(soon.map((invite) => invite.player_name as string)),
      ids: [],
    });

  const incomplete = context.players.filter((player) => !player.position || !player.date_of_birth);
  if (context.manages && incomplete.length)
    list.push({
      kind: "profile",
      title: incomplete.length === 1 ? t("1 profile missing position or birth date") : t("{count} profiles missing position or birth date", { count: incomplete.length }),
      text: t("Scores are less accurate without them: {names}.", { names: names(incomplete.map((player) => player.full_name)) }),
      ids: incomplete.map((player) => player.id),
    });
  return list;
}

/* ---------- Adding players: call-ups by email, sent by the website (/api/club-invitations) ---------- */

type CallUp = { name: string; email: string };

export async function sendCallUps(clubId: string, invitees: CallUp[], options: { youth: boolean; squad: string; team?: string; note: string }) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error(t("Please sign in again."));
  const response = await fetch(`${SITE_URL}/api/club-invitations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "create", clubId, invitees, youth: options.youth, squad: options.team ? undefined : options.squad || undefined, team: options.team || undefined, note: options.note || undefined, lang }),
  });
  const body = (await response.json().catch(() => null)) as { error?: string; sent?: unknown; skipped?: unknown } | null;
  if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);
  return body;
}

export type PendingCallUp = { id: string; name: string; expires: string; youth: boolean };

export async function loadPendingCallUps(clubId: string): Promise<PendingCallUp[]> {
  const { data } = await supabase
    .from("club_invitations")
    .select("id, player_name, expires_at, is_youth")
    .eq("club_id", clubId)
    .eq("status", "pending")
    .order("expires_at", { ascending: true });
  const now = Date.now();
  return (data ?? [])
    .filter((row) => new Date(row.expires_at as string).getTime() > now)
    .map((row) => ({ id: row.id as string, name: (row.player_name as string) || "?", expires: row.expires_at as string, youth: Boolean(row.is_youth) }));
}

export async function resendCallUp(invitationId: string) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error(t("Please sign in again."));
  const response = await fetch(`${SITE_URL}/api/club-invitations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "resend", invitationId }),
  });
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);
}

/* ---------- Vests shared between players (lib/vestRhythm, set_club_vests) ---------- */

/** For the whole club, or for one team of a trainer. */
export async function saveClubVests(clubId: string, vests: number | null, trainings: number, team?: string) {
  const { error } = await supabase.rpc("set_club_vests", { club: clubId, vests: vests ?? 0, trainings, ...(team ? { team } : {}) });
  if (error) throw error;
}
