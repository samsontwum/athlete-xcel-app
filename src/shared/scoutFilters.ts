/* Copied from the website (lib/scoutFilters.ts); keep the two the same. */
import type { PerformanceRecord } from "./performanceScore";
import { t } from "../i18n";
import { positionGroup } from "./positions";
import { matchesOrTrainings, per90Stats } from "./sessionMath";

/*
 * The filters of Find players, shared so a saved search gives the same
 * players on the search page and on the scout home.
 */

export type SearchFilters = {
  position: string;
  developmentStatus: string;
  minimumPerformance: string;
  minimumDevelopment: string;
  minimumAvailability: string;
  search: string;
  decisionFilter: string;
  selectedCriteria: string[];
  criterionMinimums: Record<string, number>;
};

export const EMPTY_FILTERS: SearchFilters = {
  position: "All",
  developmentStatus: "All",
  minimumPerformance: "0",
  minimumDevelopment: "0",
  minimumAvailability: "0",
  search: "",
  decisionFilter: "All",
  selectedCriteria: [],
  criterionMinimums: {},
};

export type FilterablePlayer = {
  profile: {
    id: string;
    full_name: string | null;
    position: string | null;
    current_club: string | null;
    nationality: string | null;
    secondary_position: string | null;
    league: string | null;
  };
  scouting: {
    rankingDirection: string;
    performanceScore: number;
    developmentScore: number;
    availability: number;
  };
  positionStats: Record<string, number>;
  decision: string | null;
};

export function filterScoutPlayers<T extends FilterablePlayer>(players: T[], filters: SearchFilters): T[] {
  const query = filters.search.toLowerCase().trim();

  return players.filter((player) => {
    if (filters.position !== "All" && normalizeScoutPosition(player.profile.position) !== filters.position) {
      return false;
    }
    if (filters.developmentStatus !== "All" && player.scouting.rankingDirection !== filters.developmentStatus) {
      return false;
    }
    if (player.scouting.performanceScore < Number(filters.minimumPerformance)) return false;
    if (player.scouting.developmentScore < Number(filters.minimumDevelopment)) return false;
    if (player.scouting.availability < Number(filters.minimumAvailability)) return false;

    // Criteria from older saved searches that are no longer measured are ignored.
    const criteriaMet = filters.selectedCriteria
      .filter((criterion) => criterion in STAT_FIELDS)
      .every((criterion) => (player.positionStats[criterion] ?? 0) >= (filters.criterionMinimums[criterion] ?? 0));
    if (!criteriaMet) return false;

    if (filters.decisionFilter !== "All") {
      const wanted = filters.decisionFilter === "none" ? null : filters.decisionFilter;
      if (player.decision !== wanted) return false;
    }

    if (query) {
      const fields = [
        player.profile.full_name,
        player.profile.current_club,
        player.profile.nationality,
        player.profile.secondary_position,
        player.profile.league,
        player.profile.position,
      ];
      if (!fields.some((field) => field?.toLowerCase().includes(query))) return false;
    }

    return true;
  });
}

/** A readable summary, used as the default name of a saved search. */
export function describeFilters(filters: SearchFilters) {
  const parts: string[] = [];
  if (filters.position !== "All") parts.push(t(filters.position));
  if (filters.developmentStatus !== "All") parts.push(t(filters.developmentStatus).toLowerCase());
  if (Number(filters.minimumPerformance) > 0) parts.push(t("score {value}+", { value: filters.minimumPerformance }));
  if (Number(filters.minimumDevelopment) > 0) parts.push(t("development {value}+", { value: filters.minimumDevelopment }));
  if (Number(filters.minimumAvailability) > 0) parts.push(t("availability {value}+", { value: filters.minimumAvailability }));
  const criteriaCount = filters.selectedCriteria.filter((criterion) => criterion in STAT_FIELDS).length;
  if (criteriaCount) parts.push(criteriaCount === 1 ? t("1 criterion") : t("{count} criteria", { count: criteriaCount }));
  if (filters.search.trim()) parts.push(`"${filters.search.trim()}"`);
  return parts.join(", ") || t("All players");
}

function normalizeScoutPosition(position: string | null): string | null {
  if (!position) return null;
  const group = positionGroup(position);
  return group === "Unknown" ? position : group;
}

/** Position criteria come from the GPS vest only: key -> performance_data column. */
const STAT_FIELDS: Record<string, string> = {
  distance: "distance_km",
  highIntensityDistance: "high_intensity_distance_km",
  sprintDistance: "sprint_distance_km",
  topSpeed: "top_speed_kmh",
  accelerations: "accelerations",
  decelerations: "decelerations",
};

/** The GPS statistics used as position criteria: per 90 minutes from matches, top speed as the peak. */
export function calculatePositionStats(performances: PerformanceRecord[]): Record<string, number> {
  const stats = per90Stats(matchesOrTrainings(performances).rows);
  return {
    distance: stats.distance,
    highIntensityDistance: stats.highIntensityDistance,
    sprintDistance: stats.sprintDistance,
    topSpeed: stats.topSpeed,
    accelerations: stats.accelerations,
    decelerations: stats.decelerations,
  };
}
