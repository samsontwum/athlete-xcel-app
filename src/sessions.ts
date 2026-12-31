import { credibleSpeed } from "./shared/sessionMath";
import { supabase } from "./supabase";

/*
 * The player's own sessions from the platform (only his own rows: the
 * database rules see to that), and the personal statistics made from
 * them: this month, this year, all time, and personal records.
 */
export type SessionRow = {
  id: number;
  match_date: string | null;
  session_type: string | null;
  minutes_played: number | null;
  distance_km: number | null;
  high_intensity_distance_km: number | null;
  sprint_distance_km: number | null;
  top_speed_kmh: number | null;
  accelerations: number | null;
  review_status: string | null;
  opponent: string | null;
  source: string | null;
  origin: string | null;
};

export async function loadMySessions(userId: string): Promise<SessionRow[]> {
  const { data, error } = await supabase
    .from("performance_data")
    .select("id, match_date, session_type, minutes_played, distance_km, high_intensity_distance_km, sprint_distance_km, top_speed_kmh, accelerations, review_status, opponent, source, origin")
    .eq("player_id", userId)
    .order("match_date", { ascending: false })
    .limit(500);
  if (error) throw error;
  return ((data ?? []) as SessionRow[]).filter((row) => row.review_status !== "rejected");
}

export type Period = "month" | "year" | "all";
export type Kind = "match" | "training";

const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

export const isTraining = (row: SessionRow) => row.session_type === "training";

export function inPeriod(row: SessionRow, period: Period, today = new Date()) {
  if (period === "all") return true;
  if (!row.match_date) return false;
  const [year, month] = row.match_date.split("-").map(Number);
  if (year !== today.getFullYear()) return false;
  return period === "year" || month === today.getMonth() + 1;
}

type Best = { value: number; date: string | null } | null;

function best(rows: SessionRow[], key: keyof SessionRow): Best {
  let found: Best = null;
  for (const row of rows) {
    const value = num(row[key]);
    if (value > 0 && (!found || value > found.value)) found = { value, date: row.match_date };
  }
  return found;
}

export function summary(rows: SessionRow[]) {
  const total = (key: keyof SessionRow) => rows.reduce((sum, row) => sum + num(row[key]), 0);
  const km = total("distance_km");
  return {
    sessions: rows.length,
    minutes: total("minutes_played"),
    km,
    kmPerSession: rows.length ? km / rows.length : 0,
    highIntensityKm: total("high_intensity_distance_km"),
    sprintKm: total("sprint_distance_km"),
    topSpeed: best(rows.filter((row) => credibleSpeed(row.top_speed_kmh) !== null), "top_speed_kmh"),
    longest: best(rows, "distance_km"),
    mostSprint: best(rows, "sprint_distance_km"),
    mostAccelerations: best(rows, "accelerations"),
  };
}

/** Kilometres per month for the last `count` months, oldest first. */
export function perMonth(rows: SessionRow[], count = 6, today = new Date()) {
  const months: { key: string; km: number; sessions: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, km: 0, sessions: 0 });
  }
  for (const row of rows) {
    const month = months.find((m) => row.match_date?.startsWith(m.key));
    if (month) {
      month.km += num(row.distance_km);
      month.sessions += 1;
    }
  }
  return months;
}
