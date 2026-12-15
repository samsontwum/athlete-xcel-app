/* Copied from the website (lib/playerDevelopment.ts); keep the two the same. */
import {
  calculatePerformanceScore,
  type PerformanceRecord,
  type PerformanceScoreOptions,
} from "./performanceScore";
import { matchesOrTrainings, per90, peak } from "./sessionMath";
import { t } from "../i18n";

/*
 * Development: the last 5 matches against the 5 matches before them.
 * Matches only (trainings ask less of a player and are not compared with
 * matches); a player without matches is compared on his trainings.
 * Volumes are per 90 minutes and the score uses the player's age group,
 * exactly like the performance score.
 */
const PERIOD = 5;
/** Fewer earlier matches than this: no comparison yet. */
const MIN_PREVIOUS = 3;

export type DevelopmentSnapshot = {
  periodLabel: string;
  startDate: string | null;
  endDate: string | null;

  performanceScore: number;

  goals: number;
  assists: number;

  passCompletion: number;
  highIntensityDistance: number;
  topSpeed: number;

  matchesPlayed: number;
  minutesPlayed: number;
};

export type PlayerDevelopment = {
  current: DevelopmentSnapshot;

  previous: DevelopmentSnapshot | null;

  performanceChange: number;

  passCompletionChange: number;
  intensityChange: number;
  topSpeedChange: number;

  goalsChange: number;
  assistsChange: number;

  rankingDirection:
    | "Rising"
    | "Stable"
    | "Falling";

  developmentScore: number;

  developmentCategory:
    | "Major Progress"
    | "Progressing"
    | "Stable"
    | "Needs Attention";

  headline: string;

  insights: string[];
};

/* -------------------------------------------------------------------------- */
/* MAIN DEVELOPMENT ENGINE                                                   */
/* -------------------------------------------------------------------------- */

export function calculatePlayerDevelopment(
  performances: PerformanceRecord[],
  position: string | null,
  options: PerformanceScoreOptions = {}
): PlayerDevelopment {
  const ordered =
    [...matchesOrTrainings(performances).rows].sort(
      (a, b) =>
        getTimestamp(a) -
        getTimestamp(b)
    );

  const currentMatches =
    getRecentMatches(
      ordered
    );

  const previousMatches =
    getPreviousMatches(
      ordered
    );

  const current =
    createSnapshot(
      currentMatches,
      position,
      t("Current period"),
      options
    );

  const previous =
    previousMatches.length > 0
      ? createSnapshot(
          previousMatches,
          position,
          t("Previous period"),
          options
        )
      : null;

  const performanceChange =
    previous
      ? current.performanceScore -
        previous.performanceScore
      : 0;

  const passCompletionChange =
    previous
      ? current.passCompletion -
        previous.passCompletion
      : 0;

  const intensityChange =
    previous
      ? current.highIntensityDistance -
        previous.highIntensityDistance
      : 0;

  const topSpeedChange =
    previous
      ? current.topSpeed -
        previous.topSpeed
      : 0;

  const goalsChange =
    previous
      ? current.goals -
        previous.goals
      : 0;

  const assistsChange =
    previous
      ? current.assists -
        previous.assists
      : 0;

  const developmentScore =
    calculateDevelopmentScore({
      performanceChange,
      passCompletionChange,
      intensityChange,
      topSpeedChange,
      goalsChange,
      assistsChange,
    });

  const rankingDirection =
    getRankingDirection(
      performanceChange
    );

  const developmentCategory =
    getDevelopmentCategory(
      developmentScore
    );

  const insights =
    generateDevelopmentInsights({
      performanceChange,
      passCompletionChange,
      intensityChange,
      topSpeedChange,
      goalsChange,
      assistsChange,
      current,
      previous,
    });

  const headline =
    generateHeadline(
      rankingDirection,
      developmentCategory,
      performanceChange
    );

  return {
    current,

    previous,

    performanceChange,

    passCompletionChange,
    intensityChange,
    topSpeedChange,

    goalsChange,
    assistsChange,

    rankingDirection,

    developmentScore,

    developmentCategory,

    headline,

    insights,
  };
}

/* -------------------------------------------------------------------------- */
/* PERIODS                                                                    */
/* -------------------------------------------------------------------------- */

function getRecentMatches(
  performances: PerformanceRecord[]
): PerformanceRecord[] {
  return performances.slice(-PERIOD);
}

function getPreviousMatches(
  performances: PerformanceRecord[]
): PerformanceRecord[] {
  const previous = performances.slice(
    Math.max(0, performances.length - 2 * PERIOD),
    Math.max(0, performances.length - PERIOD)
  );
  return previous.length >= MIN_PREVIOUS ? previous : [];
}

/* -------------------------------------------------------------------------- */
/* SNAPSHOT                                                                   */
/* -------------------------------------------------------------------------- */

function createSnapshot(
  performances: PerformanceRecord[],
  position: string | null,
  periodLabel: string,
  options: PerformanceScoreOptions = {}
): DevelopmentSnapshot {
  if (
    performances.length === 0
  ) {
    return {
      periodLabel,

      startDate: null,
      endDate: null,

      performanceScore: 0,

      goals: 0,
      assists: 0,

      passCompletion: 0,
      highIntensityDistance: 0,
      topSpeed: 0,

      matchesPlayed: 0,
      minutesPlayed: 0,
    };
  }

  const performanceScore =
    calculatePerformanceScore(
      performances,
      position,
      options
    );

  const average = (
    values: number[]
  ) => {
    if (
      values.length === 0
    ) {
      return 0;
    }

    return (
      values.reduce(
        (sum, value) =>
          sum + value,
        0
      ) / values.length
    );
  };

  const goals =
    average(
      performances.map(
        (match) =>
          Number(
            match.goals ?? 0
          )
      )
    );

  const assists =
    average(
      performances.map(
        (match) =>
          Number(
            match.assists ?? 0
          )
      )
    );

  const passCompletion =
    average(
      performances.map(
        (match) =>
          Number(
            match.pass_completion ??
              0
          )
      )
    );

  // Per 90 minutes, so a substitute appearance is compared fairly.
  const highIntensityDistance =
    per90(performances, "high_intensity_distance_km") ?? 0;

  const topSpeed =
    peak(performances, "top_speed_kmh") ?? 0;

  const minutesPlayed =
    performances.reduce(
      (sum, match) =>
        sum +
        Number(
          match.minutes_played ??
            0
        ),
      0
    );

  return {
    periodLabel,

    startDate:
      getMatchDate(
        performances[0]
      ),

    endDate:
      getMatchDate(
        performances[
          performances.length - 1
        ]
      ),

    performanceScore:
      performanceScore.overall,

    goals,
    assists,

    passCompletion,
    highIntensityDistance,
    topSpeed,

    matchesPlayed:
      performances.length,

    minutesPlayed,
  };
}

/* -------------------------------------------------------------------------- */
/* DEVELOPMENT SCORE                                                          */
/* -------------------------------------------------------------------------- */

function calculateDevelopmentScore({
  performanceChange,
  passCompletionChange,
  intensityChange,
  topSpeedChange,
  goalsChange,
  assistsChange,
}: {
  performanceChange: number;
  passCompletionChange: number;
  intensityChange: number;
  topSpeedChange: number;
  goalsChange: number;
  assistsChange: number;
}): number {
  // GPS only: football actions (goals, assists, passes) are not measured.
  void passCompletionChange;
  void goalsChange;
  void assistsChange;

  /*
   * Development is deliberately weighted toward
   * the overall performance score.
   *
   * This prevents one isolated metric from
   * completely dominating the development result.
   */

  let score = 50;

  score +=
    performanceChange * 2;

  score +=
    intensityChange * 4;

  score +=
    topSpeedChange * 1.5;

  return Math.round(
    Math.max(
      0,
      Math.min(100, score)
    )
  );
}

/* -------------------------------------------------------------------------- */
/* DIRECTION                                                                  */
/* -------------------------------------------------------------------------- */

function getRankingDirection(
  performanceChange: number
):
  | "Rising"
  | "Stable"
  | "Falling" {
  if (
    performanceChange >= 3
  ) {
    return "Rising";
  }

  if (
    performanceChange <= -3
  ) {
    return "Falling";
  }

  return "Stable";
}

/* -------------------------------------------------------------------------- */
/* CATEGORY                                                                   */
/* -------------------------------------------------------------------------- */

function getDevelopmentCategory(
  score: number
):
  | "Major Progress"
  | "Progressing"
  | "Stable"
  | "Needs Attention" {
  if (score >= 70) {
    return "Major Progress";
  }

  if (score >= 58) {
    return "Progressing";
  }

  if (score >= 43) {
    return "Stable";
  }

  return "Needs Attention";
}

/* -------------------------------------------------------------------------- */
/* INSIGHTS                                                                   */
/* -------------------------------------------------------------------------- */

function generateDevelopmentInsights({
  performanceChange,
  passCompletionChange,
  intensityChange,
  topSpeedChange,
  goalsChange,
  assistsChange,
  current,
  previous,
}: {
  performanceChange: number;
  passCompletionChange: number;
  intensityChange: number;
  topSpeedChange: number;
  goalsChange: number;
  assistsChange: number;
  current: DevelopmentSnapshot;
  previous: DevelopmentSnapshot | null;
}): string[] {
  const insights: string[] =
    [];

  if (!previous) {
    insights.push(
      t("This player does not yet have enough historical match data for a full development comparison.")
    );

    if (
      current.performanceScore >=
      80
    ) {
      insights.push(
        t("The current performance profile is already strong.")
      );
    }

    return insights;
  }

  if (
    performanceChange >= 5
  ) {
    insights.push(
      t("Overall performance has improved by {points} points compared with the previous period.", {
        points: performanceChange.toFixed(0),
      })
    );
  } else if (
    performanceChange <= -5
  ) {
    insights.push(
      t("Overall performance has dropped by {points} points compared with the previous period.", {
        points: Math.abs(performanceChange).toFixed(0),
      })
    );
  } else {
    insights.push(
      t("Overall performance has remained relatively stable.")
    );
  }

  if (
    passCompletionChange >= 3
  ) {
    insights.push(
      t("Pass completion has improved by {points} percentage points.", {
        points: passCompletionChange.toFixed(1),
      })
    );
  } else if (
    passCompletionChange <= -3
  ) {
    insights.push(
      t("Pass completion has decreased by {points} percentage points.", {
        points: Math.abs(passCompletionChange).toFixed(1),
      })
    );
  }

  if (
    intensityChange >= 0.3
  ) {
    insights.push(
      t("High-intensity distance has increased by {km} km per 90 minutes.", {
        km: intensityChange.toFixed(1),
      })
    );
  } else if (
    intensityChange <= -0.3
  ) {
    insights.push(
      t("High-intensity distance has decreased by {km} km per 90 minutes.", {
        km: Math.abs(intensityChange).toFixed(1),
      })
    );
  }

  if (
    topSpeedChange >= 1
  ) {
    insights.push(
      t("Top speed has improved by {kmh} km/h.", {
        kmh: topSpeedChange.toFixed(1),
      })
    );
  }

  if (
    goalsChange >= 0.3
  ) {
    insights.push(
      t("Goal contribution has improved compared with the previous period.")
    );
  }

  if (
    assistsChange >= 0.3
  ) {
    insights.push(
      t("Assist contribution has improved compared with the previous period.")
    );
  }

  if (
    insights.length === 1
  ) {
    insights.push(
      t("No major movement has been detected across the current development indicators.")
    );
  }

  return insights.slice(
    0,
    4
  );
}

/* -------------------------------------------------------------------------- */
/* HEADLINE                                                                   */
/* -------------------------------------------------------------------------- */

function generateHeadline(
  direction:
    | "Rising"
    | "Stable"
    | "Falling",
  category:
    | "Major Progress"
    | "Progressing"
    | "Stable"
    | "Needs Attention",
  performanceChange: number
): string {
  if (
    direction === "Rising" &&
    category === "Major Progress"
  ) {
    return t("This player is making a significant upward move.");
  }

  if (
    direction === "Rising"
  ) {
    return t("This player is trending upward with a {points}-point performance improvement.", {
      points: performanceChange.toFixed(0),
    });
  }

  if (
    direction === "Falling"
  ) {
    return t("Recent performance indicators suggest that this player needs attention.");
  }

  return t("The player's recent performance profile is stable.");
}

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function getTimestamp(
  performance: PerformanceRecord
): number {
  const match =
    performance as PerformanceRecord & {
      match_date?: string | null;
      date?: string | null;
    };

  const date =
    match.match_date ??
    match.date;

  if (!date) {
    return 0;
  }

  return new Date(
    date
  ).getTime();
}

function getMatchDate(
  performance: PerformanceRecord
): string | null {
  const match =
    performance as PerformanceRecord & {
      match_date?: string | null;
      date?: string | null;
    };

  return (
    match.match_date ??
    match.date ??
    null
  );
}