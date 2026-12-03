import { supabase } from "./supabase";
import { parseHeatmap, parseIntensity, parseSprints, parseTrack, parseZones, type HeatmapView, type IntensityView, type SprintsView, type TrackView, type ZonesView } from "./shared/trackViews";
import { isDirection, parseHalves, type AttackDirection, type HalvesView } from "./shared/pitchHalves";
import { compareProfile, compareSince, type CompareProfile, type CompareRow } from "./shared/playerCompare";
import { isTrainingSession } from "./shared/sessionMath";

/*
 * One session with its charts, read like the website's session analysis
 * (components/SessionAnalysis and SessionCharts): the numbers from
 * performance_data, the charts from session_track_views, the route from
 * session_replay (only the player and the staff of his club may load it).
 */
export type AnalysisRow = {
  id: number;
  player_id: string;
  match_date: string | null;
  session_type: string | null;
  minutes_played: number | null;
  distance_km: number | null;
  high_intensity_distance_km: number | null;
  sprint_distance_km: number | null;
  top_speed_kmh: number | null;
  accelerations: number | null;
  decelerations: number | null;
  source: string | null;
  origin: string | null;
  review_status: string | null;
  opponent: string | null;
  opponent_club_id: string | null;
  attack_direction: string | null;
  team_score: number | null;
  opponent_score: number | null;
  venue: string | null;
  played_position: string | null;
};

export type Views = {
  heatmap: HeatmapView | null;
  intensity: IntensityView | null;
  sprints: SprintsView | null;
  zones: ZonesView | null;
  halves: HalvesView | null;
  direction: AttackDirection | null;
};

export async function loadAnalysis(id: number): Promise<{ row: AnalysisRow; views: Views } | null> {
  const [session, charts] = await Promise.all([
    supabase
      .from("performance_data")
      .select(
        "id, player_id, match_date, session_type, minutes_played, distance_km, high_intensity_distance_km, sprint_distance_km, top_speed_kmh, accelerations, decelerations, source, origin, review_status, opponent, opponent_club_id, attack_direction, team_score, opponent_score, venue, played_position"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("session_track_views").select("heatmap, intensity, sprints, zones, halves").eq("session_id", id).maybeSingle(),
  ]);
  if (session.error) throw session.error;
  const row = session.data as AnalysisRow | null;
  if (!row) return null;
  const data = charts.data as Record<string, unknown> | null;
  return {
    row,
    views: {
      heatmap: parseHeatmap(data?.heatmap),
      intensity: parseIntensity(data?.intensity),
      sprints: parseSprints(data?.sprints),
      zones: parseZones(data?.zones),
      halves: row.session_type !== "training" ? parseHalves(data?.halves) : null,
      direction: isDirection(row.attack_direction) ? row.attack_direction : null,
    },
  };
}

export async function loadReplay(id: number): Promise<TrackView | null> {
  const { data, error } = await supabase.rpc("session_replay", { check_session: id });
  return error ? null : parseTrack(data);
}

/* ---------- Compared with the average (components/SessionCompare on the website) ---------- */

const COMPARE_COLUMNS =
  "id, player_id, minutes_played, top_speed_kmh, distance_km, high_intensity_distance_km, sprint_distance_km, accelerations, decelerations, source, origin, review_status, session_type, match_date";

/** The player's other sessions of the same kind in the last 120 days, as one average. */
export async function loadAverage(row: AnalysisRow): Promise<CompareProfile | null> {
  const { data, error } = await supabase
    .from("performance_data")
    .select(COMPARE_COLUMNS)
    .eq("player_id", row.player_id)
    .neq("id", row.id)
    .gte("match_date", compareSince());
  if (error || !data) return null;
  const training = isTrainingSession(row);
  const same = (data as (CompareRow & { session_type?: string | null })[]).filter((item) => isTrainingSession(item) === training);
  return compareProfile(same, { topSpeed: "average" });
}

/* ---------- Direction of play (components/HalvesHeatmap on the website) ---------- */

export async function saveDirection(id: number, direction: AttackDirection) {
  const { error } = await supabase.rpc("set_attack_direction", { sessions: [id], direction });
  if (error) throw error;
}

export async function loadPosition(playerId: string) {
  const { data } = await supabase.from("profiles").select("position").eq("id", playerId).maybeSingle();
  return typeof data?.position === "string" ? data.position : null;
}
