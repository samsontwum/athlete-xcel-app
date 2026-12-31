/* Copied from the website (lib/performanceScore.ts); keep the two the same. */
import { positionGroup } from "./positions";
import { ageOn, credibleSpeed } from "./sessionMath";

export type PerformanceRecord = {
  match_date?: string | null;
  minutes_played: number | null;
  goals: number | null;
  assists: number | null;
  shots: number | null;
  shots_on_target: number | null;
  passes: number | null;
  pass_completion: number | null;
  key_passes: number | null;
  progressive_passes: number | null;
  tackles: number | null;
  interceptions: number | null;
  clearances: number | null;
  recoveries: number | null;
  distance_km: number | null;
  sprint_distance_km: number | null;
  high_intensity_distance_km: number | null;
  top_speed_kmh: number | null;
  accelerations: number | null;
  decelerations: number | null;
  /** "match" or "training"; empty for older rows (counted as match). */
  session_type?: string | null;
};

export type AgeGroup =
  | "Under 13"
  | "13-16"
  | "17-21"
  | "22+"
  | "Unknown";


export function getAgeGroup(
  age: number | null | undefined
): AgeGroup {
  if (
    age === null ||
    age === undefined ||
    !Number.isFinite(age)
  ) {
    return "Unknown";
  }

  if (age >= 5 && age < 13) {
    return "Under 13";
  }

  if (age >= 13 && age <= 16) {
    return "13-16";
  }

  if (age >= 17 && age <= 21) {
    return "17-21";
  }

  if (age >= 22) {
    return "22+";
  }

  return "Unknown";
}

export type AgePerformanceComparison = {
  age: number | null;
  ageGroup: AgeGroup;

  physicalInterpretation:
    | "Developmental"
    | "Developing"
    | "Adult"
    | "Unknown";

  footballInterpretation:
    | "Developmental"
    | "Developing"
    | "Established"
    | "Unknown";

  physicalMetrics: string[];
  footballMetrics: string[];

  explanation: string;
};

export function createAgePerformanceComparison(
  dateOfBirth: string | null | undefined
): AgePerformanceComparison {
  const age = ageOn(dateOfBirth);
  const ageGroup = getAgeGroup(age);

  if (age === null) {
    return {
      age: null,
      ageGroup: "Unknown",
      physicalInterpretation: "Unknown",
      footballInterpretation: "Unknown",
      physicalMetrics: [],
      footballMetrics: [],
      explanation:
        "Age is unavailable. Performance should be interpreted without an age-specific comparison.",
    };
  }

  if (ageGroup === "Under 13" || ageGroup === "13-16") {
    return {
      age,
      ageGroup,
      physicalInterpretation: "Developmental",
      footballInterpretation: "Developmental",

      physicalMetrics: [
        "distance_km",
        "high_intensity_distance_km",
        "sprint_distance_km",
        "top_speed_kmh",
        "accelerations",
        "decelerations",
      ],

      footballMetrics: [],

      explanation:
        "Physical scores are compared with age-appropriate standards. Biological development still varies a lot between players of the same age, so technical and football actions should provide important context.",
    };
  }

  if (ageGroup === "17-21") {
    return {
      age,
      ageGroup,
      physicalInterpretation: "Developing",
      footballInterpretation: "Developing",

      physicalMetrics: [
        "distance_km",
        "high_intensity_distance_km",
        "sprint_distance_km",
        "top_speed_kmh",
        "accelerations",
        "decelerations",
      ],

      footballMetrics: [],

      explanation:
        "Performance should be evaluated through both current output and development trajectory. Physical metrics are increasingly relevant but should still be interpreted within the player's development stage.",
    };
  }

  return {
    age,
    ageGroup: "22+",
    physicalInterpretation: "Adult",
    footballInterpretation: "Established",

    physicalMetrics: [
      "distance_km",
      "high_intensity_distance_km",
      "sprint_distance_km",
      "top_speed_kmh",
      "accelerations",
      "decelerations",
    ],

    footballMetrics: [],

    explanation:
      "Physical and football output can be interpreted more directly as part of an established adult performance profile.",
  };
}

export type AgePerformanceContext = {
  age: number | null;
  ageGroup: AgeGroup;
};

export function createAgePerformanceContext(
  age: number | null | undefined
): AgePerformanceContext {
  return {
    age:
      age !== null &&
      age !== undefined &&
      Number.isFinite(age)
        ? age
        : null,
    ageGroup: getAgeGroup(age),
  };
}

export type Position =
  | "Goalkeeper"
  | "Centre Back"
  | "Midfielder"
  | "Forward"
  | "Full Back"
  | "Winger"
  | "Unknown";

export type ScoreComponent = {
  key: string;
  label: string;
  score: number;
  weight: number;
  contribution: number;
  description: string;
};

export type PerformanceScore = {
  overall: number;
  label: string;
  position: Position;
  components: ScoreComponent[];
  dataQuality: number;

  /**
   * Age comparison is contextual only.
   * It does not alter the existing performance score.
   */
  ageComparison?: AgePerformanceComparison;

  /**
   * Leeftijdscontext.
   *
   * Deze context verandert de bestaande score NIET.
   * Hij maakt alleen duidelijk binnen welke leeftijdsgroep
   * de performance geïnterpreteerd moet worden.
   */
  ageContext?: AgePerformanceContext;

  /** True when the player has no matches and the score uses training sessions. */
  basedOnTraining?: boolean;
};

/*
 * Score parts, all measured by the GPS vest:
 * - endurance: distance per 90 minutes
 * - intensity: high-intensity running per 90 minutes
 * - speed: highest top speed
 * - sprinting: sprint distance per 90 minutes
 * - explosiveness: accelerations and decelerations per 90 minutes
 */
type CategoryScores = {
  endurance: number;
  intensity: number;
  speed: number;
  sprinting: number;
  explosiveness: number;
};

;



export type PerformanceScoreOptions = {
  /**
   * Used to compare physical output with
   * age-appropriate standards.
   */
  dateOfBirth?: string | null;
  age?: number | null;
};

export function calculatePerformanceScore(
  performances: PerformanceRecord[],
  position: Position | string | null | undefined,
  options: PerformanceScoreOptions = {}
): PerformanceScore {
  const normalizedPosition = normalizePosition(position);

  /*
   * The age on the day of the latest session, not today: a match keeps
   * its score when the player gets older.
   */
  const latest = performances.reduce(
    (last, session) => (session.match_date && session.match_date > last ? session.match_date : last),
    ""
  );
  const age =
    options.age ?? ageOn(options.dateOfBirth, latest || Date.now());

  if (performances.length === 0) {
    return {
      overall: 0,
      label: "Insufficient data",
      position: normalizedPosition,
      components: [],
      dataQuality: 0,
    };
  }

  /*
   * Scores compare with match norms (per 90 minutes), so training
   * sessions are left out when the player has matches. Top speed is a
   * peak and counts from every session. A player with only training
   * sessions is scored on those, and the result says so.
   */
  const matchSessions = performances.filter(
    (session) => session.session_type !== "training"
  );
  const basedOnTraining = matchSessions.length === 0;
  const scored = basedOnTraining ? performances : matchSessions;

  const categories = calculateCategoryScores(
    scored,
    physicalStandard(options.age ?? exactAge(options.dateOfBirth, latest || Date.now()), normalizedPosition),
    performances
  );

  /*
   * A category without any recorded data (for example no GPS
   * data) is left out instead of counting as 0. "Not measured"
   * is not the same as "performed badly". The remaining
   * weights are scaled back to 100%.
   */
  const scoresForWeights = Object.fromEntries(
    Object.entries(categories).map(([key, value]) => [
      key,
      value ?? 0,
    ])
  ) as CategoryScores;

  const measuredComponents =
    buildPositionComponents(
      normalizedPosition,
      scoresForWeights
    ).filter(
      (component) =>
        categories[component.key as keyof CategoryScores] !== null
    );

  const measuredWeight = measuredComponents.reduce(
    (total, component) => total + component.weight,
    0
  );

  const components = measuredComponents.map(
    (component) => {
      const weight =
        measuredWeight > 0
          ? (component.weight / measuredWeight) * 100
          : 0;

      return {
        ...component,
        weight: Math.round(weight),
        contribution: component.score * weight,
      };
    }
  );

  /*
   * Weights add up to 100, so the overall score is the sum of
   * the contributions divided by 100.
   */
  const weightedTotal = components.reduce(
    (total, component) =>
      total + component.contribution,
    0
  );

  const overall =
    components.length > 0
      ? Math.round(weightedTotal / 100)
      : 0;

  const dataQuality =
    calculateDataQuality(scored);

  return {
    overall,
    label: components.length > 0 ? getScoreLabel(overall) : "Insufficient data",
    position: normalizedPosition,
    components,
    dataQuality,
    ageContext: createAgePerformanceContext(age),
    basedOnTraining,
  };
}

/* -------------------------------------------------------------------------- */
/* Category calculations                                                       */
/* -------------------------------------------------------------------------- */

type MeasuredCategoryScores = {
  [K in keyof CategoryScores]: number | null;
};

/*
 * A reference level per number: `floor` gives 0 points, `typical` 50
 * points (a regular player of that age at amateur or youth level) and
 * `elite` 90 points (elite academy / professional level). Above elite the
 * score climbs to 100. So 50 means "normal for your age", not "half".
 *
 * The levels follow published match-analysis research, translated to the
 * speed limits of ATHLETE-XCEL (high intensity from 14.4 km/h, sprint from
 * 19.8 km/h) and to a 2 Hz vest:
 *  - distance per 90 minutes is similar from U13 to adults (about
 *    100-120 m a minute in academy matches; Harley et al. 2010), amateur
 *    players cover less than professionals (about 8.5 against 10-11 km);
 *  - peak speed rises clearly with age: about 23 km/h at U13 and 27 km/h
 *    at U17 (Mendez-Villanueva et al. 2015), 32-34 km/h for professionals;
 *  - running above fixed speed limits is much lower for young players.
 *  - accelerations and decelerations (2 m/s² for about a second, counted
 *    on a 2 Hz GPS) are far fewer than on 10 Hz pro systems: the levels
 *    come from the first real matches on ATHLETE-XCEL.
 * These are starting points: recalibrate them per age group once the
 * pilot has enough real matches.
 */
export type Reference = { floor: number; typical: number; elite: number };

export type PhysicalStandard = {
  distancePer90: Reference;
  highIntensityPer90: Reference;
  sprintPer90: Reference;
  topSpeed: Reference;
  accelerationsPer90: Reference;
};

const ADULT: PhysicalStandard = {
  distancePer90: { floor: 5, typical: 8.5, elite: 11 },
  highIntensityPer90: { floor: 0, typical: 1.3, elite: 2.6 },
  sprintPer90: { floor: 0, typical: 0.35, elite: 0.8 },
  topSpeed: { floor: 21, typical: 28.5, elite: 33 },
  accelerationsPer90: { floor: 0, typical: 12, elite: 25 },
};

const PHYSICAL_STANDARDS: Record<AgeGroup, PhysicalStandard> = {
  "Under 13": {
    distancePer90: { floor: 4.5, typical: 7.5, elite: 9.5 },
    highIntensityPer90: { floor: 0, typical: 0.6, elite: 1.3 },
    sprintPer90: { floor: 0, typical: 0.08, elite: 0.25 },
    topSpeed: { floor: 17, typical: 23, elite: 27 },
    accelerationsPer90: { floor: 0, typical: 9, elite: 20 },
  },
  "13-16": {
    distancePer90: { floor: 5, typical: 8, elite: 10 },
    highIntensityPer90: { floor: 0, typical: 0.9, elite: 1.9 },
    sprintPer90: { floor: 0, typical: 0.18, elite: 0.5 },
    topSpeed: { floor: 19, typical: 26, elite: 30 },
    accelerationsPer90: { floor: 0, typical: 10, elite: 22 },
  },
  "17-21": {
    distancePer90: { floor: 5, typical: 8.5, elite: 10.5 },
    highIntensityPer90: { floor: 0, typical: 1.2, elite: 2.4 },
    sprintPer90: { floor: 0, typical: 0.3, elite: 0.7 },
    topSpeed: { floor: 20.5, typical: 28, elite: 32 },
    accelerationsPer90: { floor: 0, typical: 12, elite: 25 },
  },
  "22+": ADULT,
  // Without a date of birth we cannot know the age: the adult levels are used.
  Unknown: ADULT,
};

/*
 * Goalkeepers run far less than outfield players: 5.6 km a match against
 * 10 to 11 km, with about 56 m of high-speed running and 11 m of sprints
 * (Di Salvo et al. 2008, elite goalkeepers). Measured with outfield levels
 * a good goalkeeper would score close to 0, so the running levels are his
 * own, as a share of the outfield level for his age. Top speed and
 * accelerations keep the outfield levels until there is goalkeeper data.
 */
const GOALKEEPER_SHARE = { distance: 0.52, highIntensity: 0.12, sprint: 0.06 };

/*
 * The age each group's levels stand for. Between two of these ages the
 * levels move gradually, so a player does not lose points on his birthday.
 */
const AGE_ANCHORS: [number, AgeGroup][] = [
  [11, "Under 13"],
  [15, "13-16"],
  [19.5, "17-21"],
  [23, "22+"],
];

const YEAR_MS = 365.25 * 24 * 3600 * 1000;

/* Age with decimals, for the levels only. */
function exactAge(dateOfBirth: string | null | undefined, on: string | number): number | null {
  if (ageOn(dateOfBirth, on) === null) return null;
  return (new Date(on).getTime() - new Date(dateOfBirth!).getTime()) / YEAR_MS;
}

const mixReference = (a: Reference, b: Reference, share: number): Reference => ({
  floor: a.floor + (b.floor - a.floor) * share,
  typical: a.typical + (b.typical - a.typical) * share,
  elite: a.elite + (b.elite - a.elite) * share,
});

const scaleReference = (reference: Reference, share: number): Reference => ({
  floor: reference.floor * share,
  typical: reference.typical * share,
  elite: reference.elite * share,
});

/** The levels for an exact age (adult levels without an age) and position. */
export function physicalStandard(age: number | null | undefined, position: Position = "Unknown"): PhysicalStandard {
  let standard = ADULT;
  if (age !== null && age !== undefined && Number.isFinite(age)) {
    const next = AGE_ANCHORS.findIndex(([anchor]) => age < anchor);
    if (next === 0) standard = PHYSICAL_STANDARDS[AGE_ANCHORS[0][1]];
    else if (next > 0) {
      const [fromAge, from] = AGE_ANCHORS[next - 1];
      const [toAge, to] = AGE_ANCHORS[next];
      const share = (age - fromAge) / (toAge - fromAge);
      const a = PHYSICAL_STANDARDS[from];
      const b = PHYSICAL_STANDARDS[to];
      standard = {
        distancePer90: mixReference(a.distancePer90, b.distancePer90, share),
        highIntensityPer90: mixReference(a.highIntensityPer90, b.highIntensityPer90, share),
        sprintPer90: mixReference(a.sprintPer90, b.sprintPer90, share),
        topSpeed: mixReference(a.topSpeed, b.topSpeed, share),
        accelerationsPer90: mixReference(a.accelerationsPer90, b.accelerationsPer90, share),
      };
    }
  }
  if (position !== "Goalkeeper") return standard;
  return {
    ...standard,
    distancePer90: scaleReference(standard.distancePer90, GOALKEEPER_SHARE.distance),
    highIntensityPer90: scaleReference(standard.highIntensityPer90, GOALKEEPER_SHARE.highIntensity),
    sprintPer90: scaleReference(standard.sprintPer90, GOALKEEPER_SHARE.sprint),
  };
}

/** The typical level per age group: the 50 points of the score. Also used by the coach tips and the app's exercises. */
export function typicalLevels(group: AgeGroup) {
  const standard = PHYSICAL_STANDARDS[group];
  return {
    speed: standard.topSpeed.typical,
    distance90: standard.distancePer90.typical,
    hi90: standard.highIntensityPer90.typical,
    sprint90: standard.sprintPer90.typical,
    acc90: standard.accelerationsPer90.typical,
  };
}

/* 0 at the floor, 50 at the typical level, 90 at the elite level, up to 100 above it. */
export function referenceScore(value: number, { floor, typical, elite }: Reference): number {
  if (value <= floor) return 0;
  if (value < typical) return (50 * (value - floor)) / (typical - floor);
  if (value < elite) return 50 + (40 * (value - typical)) / (elite - typical);
  return Math.min(100, 90 + (10 * (value - elite)) / ((elite - typical) / 2));
}

/** Below this many minutes in total, the score fills up with the typical level. */
const SCORE_MIN_MINUTES = 45;

type NumericField = Exclude<keyof PerformanceRecord, "match_date" | "session_type">;

function calculateCategoryScores(
  performances: PerformanceRecord[],
  standard: PhysicalStandard = ADULT,
  /** Every session, matches and training: used for peak values like top speed. */
  allSessions: PerformanceRecord[] = performances
): MeasuredCategoryScores {
  const minutesOf = (match: PerformanceRecord) =>
    Number(match.minutes_played ?? 0);

  const isRecorded = (value: unknown) =>
    value !== null && value !== undefined;

  /*
   * Counting stats (goals, tackles, distance, ...) are expressed per
   * 90 minutes. A substitute who plays 20 minutes is no longer
   * compared with a player who played the full match.
   *
   * With less than 45 minutes in total, the missing minutes count at the
   * typical level: one great cameo cannot give an extreme score, and a
   * short substitute appearance is no longer scored as if he stood still.
   *
   * Older imports without minutes fall back to a per-match average.
   */
  const per90 = (field: NumericField, reference: Reference): number | null => {
    const recorded = performances.filter((match) =>
      isRecorded(match[field])
    );

    if (recorded.length === 0) {
      return null;
    }

    const withMinutes = recorded.filter(
      (match) => minutesOf(match) > 0
    );

    if (withMinutes.length > 0) {
      const total = withMinutes.reduce(
        (sum, match) => sum + Number(match[field]),
        0
      );

      const minutes = withMinutes.reduce(
        (sum, match) => sum + minutesOf(match),
        0
      );

      const missing = Math.max(0, SCORE_MIN_MINUTES - minutes);
      return ((total + (reference.typical * missing) / 90) / (minutes + missing)) * 90;
    }

    return (
      recorded.reduce(
        (sum, match) => sum + Number(match[field]),
        0
      ) / recorded.length
    );
  };

  // Speeds no player can reach are GPS errors and are left out.
  const topSpeed = (): number | null => {
    const values = allSessions
      .map((match) => credibleSpeed(match.top_speed_kmh))
      .filter((value): value is number => value !== null);

    return values.length > 0 ? Math.max(...values) : null;
  };

  const scale = (value: number | null, reference: Reference): number | null =>
    value === null ? null : referenceScore(value, reference);

  /*
   * Average of the parts that were measured. Returns null when
   * nothing in this category was measured.
   */
  const combine = (parts: (number | null)[]): number | null => {
    const measured = parts.filter(
      (part): part is number => part !== null
    );

    if (measured.length === 0) {
      return null;
    }

    return (
      measured.reduce((sum, part) => sum + part, 0) /
      measured.length
    );
  };

  /* ------------------------- GPS (vest) ------------------------- */

  const rate = (field: NumericField, reference: Reference) => scale(per90(field, reference), reference);

  const endurance = rate("distance_km", standard.distancePer90);
  const intensity = rate("high_intensity_distance_km", standard.highIntensityPer90);
  const speed = scale(topSpeed(), standard.topSpeed);
  const sprinting = rate("sprint_distance_km", standard.sprintPer90);
  const explosiveness = combine([
    rate("accelerations", standard.accelerationsPer90),
    rate("decelerations", standard.accelerationsPer90),
  ]);

  return { endurance, intensity, speed, sprinting, explosiveness };
}

/* -------------------------------------------------------------------------- */
/* Position weighting                                                         */
/* -------------------------------------------------------------------------- */

/*
 * How much each GPS part counts per position. A winger lives on speed and
 * sprints, a midfielder on endurance and intensity, a centre back on
 * speed and explosive changes of direction.
 */
const POSITION_WEIGHTS: Record<Position, Record<keyof CategoryScores, number>> = {
  Goalkeeper: { endurance: 10, intensity: 15, speed: 20, sprinting: 15, explosiveness: 40 },
  "Centre Back": { endurance: 20, intensity: 20, speed: 25, sprinting: 15, explosiveness: 20 },
  "Full Back": { endurance: 20, intensity: 25, speed: 20, sprinting: 20, explosiveness: 15 },
  Midfielder: { endurance: 30, intensity: 25, speed: 15, sprinting: 10, explosiveness: 20 },
  Winger: { endurance: 10, intensity: 20, speed: 25, sprinting: 25, explosiveness: 20 },
  Forward: { endurance: 15, intensity: 15, speed: 25, sprinting: 20, explosiveness: 25 },
  Unknown: { endurance: 20, intensity: 20, speed: 20, sprinting: 20, explosiveness: 20 },
};

const PARTS: { key: keyof CategoryScores; label: string; description: string }[] = [
  { key: "endurance", label: "Endurance", description: "Distance per 90 minutes." },
  { key: "intensity", label: "Intensity", description: "High-intensity running per 90 minutes." },
  { key: "speed", label: "Speed", description: "Highest top speed in any session." },
  { key: "sprinting", label: "Sprinting", description: "Sprint distance per 90 minutes." },
  { key: "explosiveness", label: "Explosiveness", description: "Accelerations and decelerations per 90 minutes." },
];

function buildPositionComponents(
  position: Position,
  scores: CategoryScores
): ScoreComponent[] {
  const weights = POSITION_WEIGHTS[position];
  return PARTS.map((part) => component(part.key, part.label, scores[part.key], weights[part.key], part.description));
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function component(
  key: string,
  label: string,
  score: number,
  weight: number,
  description: string
): ScoreComponent {
  return {
    key,
    label,
    score: Math.round(score),
    weight,
    contribution:
      Math.round(score) * weight,
    description,
  };
}

function normalizePosition(
  position: string | null | undefined
): Position {
  return positionGroup(position);
}

function calculateDataQuality(
  performances: PerformanceRecord[]
): number {
  if (performances.length === 0) {
    return 0;
  }

  const possibleFields = [
    "minutes_played",
    "distance_km",
    "sprint_distance_km",
    "high_intensity_distance_km",
    "top_speed_kmh",
    "accelerations",
    "decelerations",
  ] as const;

  let available = 0;
  let total = 0;

  performances.forEach(
    (performance) => {
      possibleFields.forEach(
        (field) => {
          total++;

          const value =
            performance[field];

          if (
            value !== null &&
            value !== undefined
          ) {
            available++;
          }
        }
      );
    }
  );

  if (total === 0) {
    return 0;
  }

  const fieldCompleteness =
    (available / total) * 100;

  /*
   * A larger match sample gives us more confidence.
   * We cap the sample contribution at 20 matches.
   */
  const sampleQuality =
    Math.min(
      performances.length / 20,
      1
    ) * 100;

  return Math.round(
    fieldCompleteness * 0.7 +
      sampleQuality * 0.3
  );
}

/* 50 is the typical level for the age group, 90 elite level. */
function getScoreLabel(
  score: number
): string {
  if (score >= 90) {
    return "Elite profile";
  }

  if (score >= 75) {
    return "Strong profile";
  }

  if (score >= 60) {
    return "Promising profile";
  }

  if (score >= 40) {
    return "Developing profile";
  }

  return "Early profile";
}