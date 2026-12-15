/* Copied from the website (lib/scoutingEngine.ts); keep the two the same. */
import {
  calculatePerformanceScore,
  type PerformanceRecord,
  type PerformanceScore,
  type PerformanceScoreOptions,
} from "./performanceScore";

import {
  calculatePlayerDevelopment,
  type PlayerDevelopment,
} from "./playerDevelopment";
import { t } from "../i18n";
import { matchesOrTrainings, minutesShare } from "./sessionMath";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type ScoutingConfidence =
  | "High"
  | "Medium"
  | "Low";

export type ScoutingProfile = {
  performance: PerformanceScore;
  development: PlayerDevelopment;

  performanceScore: number;
  developmentScore: number;
  availability: number;

  scoutScore: number;

  performanceLabel: string;
  developmentLabel: string;

  rankingDirection:
    | "Rising"
    | "Stable"
    | "Falling";

  dataQuality: number;

  performanceConfidence:
    ScoutingConfidence;

  developmentConfidence:
    ScoutingConfidence;

  scoutingConfidence:
    ScoutingConfidence;

  matches: number;
  minutes: number;

  strengths: string[];
  watchPoints: string[];
};

/* -------------------------------------------------------------------------- */
/* MAIN ENGINE                                                                */
/* -------------------------------------------------------------------------- */

export function calculateScoutingProfile(
  allPerformances: PerformanceRecord[],
  position: string | null | undefined,
  options: PerformanceScoreOptions = {}
): ScoutingProfile {
  // Matches only (trainings when there is no match yet), like every score.
  const performances = matchesOrTrainings(allPerformances).rows;

  const performance =
    calculatePerformanceScore(
      performances,
      position,
      options
    );

  const development =
    calculatePlayerDevelopment(
      performances,
      position ?? null,
      options
    );

  const availability =
    calculateAvailability(
      performances
    );

  const dataQuality =
    performance.dataQuality;

  const scoutScore =
    calculateScoutScore({
      performanceScore:
        performance.overall,

      developmentScore:
        development.developmentScore,

      availability,

      dataQuality,
    });

  const performanceConfidence =
    getPerformanceConfidence(
      performances,
      dataQuality
    );

  const developmentConfidence =
    getDevelopmentConfidence(
      performances
    );

  const scoutingConfidence =
    getOverallConfidence(
      performanceConfidence,
      developmentConfidence,
      dataQuality
    );

  const strengths =
    generateStrengths(
      performance,
      development,
      availability
    );

  const watchPoints =
    generateWatchPoints(
      performance,
      development,
      availability,
      dataQuality,
      performances.length
    );

  const minutes =
    performances.reduce(
      (total, match) =>
        total +
        Number(
          match.minutes_played ?? 0
        ),
      0
    );

  return {
    performance,

    development,

    performanceScore:
      performance.overall,

    developmentScore:
      development.developmentScore,

    availability,

    scoutScore,

    performanceLabel:
      performance.label,

    developmentLabel:
      development.developmentCategory,

    rankingDirection:
      development.rankingDirection,

    dataQuality,

    performanceConfidence,

    developmentConfidence,

    scoutingConfidence,

    matches:
      performances.length,

    minutes,

    strengths,

    watchPoints,
  };
}

/* -------------------------------------------------------------------------- */
/* SCOUT SCORE                                                                */
/* -------------------------------------------------------------------------- */

function calculateScoutScore({
  performanceScore,
  developmentScore,
  availability,
  dataQuality,
}: {
  performanceScore: number;
  developmentScore: number;
  availability: number;
  dataQuality: number;
}): number {
  /*
   * Central ATHLETE-XCEL scouting score.
   *
   * Performance is the strongest signal.
   * Development is the second strongest.
   * Availability contributes to reliability.
   * Data quality prevents incomplete datasets
   * from being treated exactly like complete ones.
   */

  const rawScore =
    performanceScore * 0.45 +
    developmentScore * 0.30 +
    availability * 0.15 +
    dataQuality * 0.10;

  return Math.round(
    clamp(rawScore)
  );
}

/* -------------------------------------------------------------------------- */
/* AVAILABILITY                                                               */
/* -------------------------------------------------------------------------- */

/* Share of the match time played: average minutes per match against 90, in %. */
function calculateAvailability(
  performances: PerformanceRecord[]
): number {
  return minutesShare(performances);
}

/* -------------------------------------------------------------------------- */
/* CONFIDENCE                                                                 */
/* -------------------------------------------------------------------------- */

function getPerformanceConfidence(
  performances: PerformanceRecord[],
  dataQuality: number
): ScoutingConfidence {
  const matches =
    performances.length;

  if (
    matches >= 10 &&
    dataQuality >= 75
  ) {
    return "High";
  }

  if (
    matches >= 5 &&
    dataQuality >= 50
  ) {
    return "Medium";
  }

  return "Low";
}

function getDevelopmentConfidence(
  performances: PerformanceRecord[]
): ScoutingConfidence {
  /*
   * The development engine compares:
   *
   * Current period = latest 5 matches
   * Previous period = previous 5 matches
   *
   * Therefore 10+ matches are required for
   * a complete comparison.
   */

  if (
    performances.length >= 15
  ) {
    return "High";
  }

  if (
    performances.length >= 10
  ) {
    return "Medium";
  }

  return "Low";
}

function getOverallConfidence(
  performanceConfidence:
    ScoutingConfidence,
  developmentConfidence:
    ScoutingConfidence,
  dataQuality: number
): ScoutingConfidence {
  if (
    performanceConfidence ===
      "High" &&
    developmentConfidence ===
      "High" &&
    dataQuality >= 75
  ) {
    return "High";
  }

  if (
    performanceConfidence ===
      "Low" ||
    developmentConfidence ===
      "Low" ||
    dataQuality < 40
  ) {
    return "Low";
  }

  return "Medium";
}

/* -------------------------------------------------------------------------- */
/* STRENGTHS                                                                  */
/* -------------------------------------------------------------------------- */

function generateStrengths(
  performance: PerformanceScore,
  development: PlayerDevelopment,
  availability: number
): string[] {
  const strengths: string[] =
    [];

  if (
    performance.overall >= 80
  ) {
    strengths.push(
      t("Strong current performance profile.")
    );
  }

  if (
    development.developmentScore >=
    70
  ) {
    strengths.push(
      t("Positive development indicators.")
    );
  }

  if (
    development.performanceChange >=
    5
  ) {
    strengths.push(
      t("Recent performance is trending upward.")
    );
  }

  if (
    development.passCompletionChange >=
    3
  ) {
    strengths.push(
      t("Passing efficiency is improving.")
    );
  }

  if (
    development.topSpeedChange >=
    1
  ) {
    strengths.push(
      t("Top-speed output is improving.")
    );
  }

  if (
    availability >= 80
  ) {
    strengths.push(
      t("Strong availability across the recorded match sample.")
    );
  }

  performance.components.forEach(
    (component) => {
      if (
        component.score >= 80 &&
        strengths.length < 5
      ) {
        strengths.push(
          t("{part} is a strong part of the current profile.", { part: t(component.label) })
        );
      }
    }
  );

  if (
    strengths.length === 0
  ) {
    strengths.push(
      t("The available data contains signals worth further investigation.")
    );
  }

  return strengths.slice(
    0,
    5
  );
}

/* -------------------------------------------------------------------------- */
/* WATCH POINTS                                                               */
/* -------------------------------------------------------------------------- */

function generateWatchPoints(
  performance: PerformanceScore,
  development: PlayerDevelopment,
  availability: number,
  dataQuality: number,
  matchCount: number
): string[] {
  const points: string[] =
    [];

  if (
    development.rankingDirection ===
    "Falling"
  ) {
    points.push(
      t("Recent development is trending downward and should be investigated.")
    );
  }

  if (
    development.performanceChange < 0
  ) {
    points.push(
      t("Current performance is below the previous comparison period.")
    );
  }

  if (
    availability < 70
  ) {
    points.push(
      t("Availability is relatively low in the recorded match sample.")
    );
  }

  if (
    dataQuality < 50
  ) {
    points.push(
      t("Data quality is limited, so the profile should be interpreted cautiously.")
    );
  }

  if (
    performance.overall < 60
  ) {
    points.push(
      t("The current performance score is not yet a strong positive signal.")
    );
  }

  if (
    matchCount < 10
  ) {
    points.push(
      t("There is not yet enough historical data for a strong development comparison.")
    );
  }

  if (
    points.length === 0
  ) {
    points.push(
      t("No major statistical warning signal was identified; live scouting context remains essential.")
    );
  }

  return points.slice(
    0,
    5
  );
}

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function clamp(
  value: number,
  min = 0,
  max = 100
): number {
  return Math.min(
    max,
    Math.max(
      min,
      value
    )
  );
}
/**
 * Discovery score (0-100): current level, development and recent movement
 * together. Used for "Hidden talent" in Find players.
 */
export function discoveryScore(development: PlayerDevelopment): number {
  const movement = Math.max(0, Math.min(100, 50 + development.performanceChange * 5));
  const score = development.current.performanceScore * 0.45 + development.developmentScore * 0.35 + movement * 0.2;
  return Math.round(Math.max(0, Math.min(100, score)));
}
