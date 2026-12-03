import { supabase } from "./supabase";
import type { SessionRow } from "./sessions";
import { vestRhythm } from "./shared/vestRhythm";
import { weeklyGoal, type GoalMetric, type WeeklyGoal } from "./shared/weeklyGoal";

/*
 * The goal of the week, worked out exactly like the player home page on
 * the website: the club's vest rhythm sets how long a turn lasts, and an
 * active scout prediction steers which number the goal is about.
 */
const SCOUT_METRICS: GoalMetric[] = ["top_speed_kmh", "distance_km", "sprint_distance_km", "high_intensity_distance_km", "accelerations"];

export async function loadGoal(rows: SessionRow[]): Promise<{ goal: WeeklyGoal; periodWeeks: number }> {
  const [rhythm, belief] = await Promise.all([supabase.rpc("my_club_rhythm"), supabase.rpc("my_scout_belief")]);
  const club = !rhythm.error && Array.isArray(rhythm.data) ? rhythm.data[0] ?? null : null;
  const periodWeeks = club ? vestRhythm({ vestCount: club.vest_count, trainingsPerWeek: club.trainings_per_week, squadSize: club.squad_size }).weeks : 1;
  const goals = belief.data && typeof belief.data === "object" && Array.isArray((belief.data as { goals?: unknown }).goals) ? ((belief.data as { goals: unknown[] }).goals as Record<string, unknown>[]) : [];
  const active = goals.find((goal) => goal && goal.status === "active" && SCOUT_METRICS.includes(goal.metric as GoalMetric));
  const scoutMetric = active ? (active.metric as GoalMetric) : null;
  return { goal: weeklyGoal(rows, new Date(), periodWeeks, scoutMetric), periodWeeks };
}
