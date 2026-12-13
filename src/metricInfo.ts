import type { Area } from "./improve";
import { isTraining, type SessionRow } from "./sessions";

/*
 * "What does this mean?": a short explanation behind every number, in
 * the player's words: what it is, how the vest measures it, why it
 * matters, and which exercises help.
 */

export type MetricKey =
  | "distance"
  | "top_speed"
  | "high_intensity"
  | "sprint_distance"
  | "accelerations"
  | "decelerations"
  | "minutes"
  | "metres_per_minute";

export type MetricText = { title: string; what: string; how: string; why: string; area: Area | null };

export const METRICS: Record<MetricKey, MetricText> = {
  distance: {
    title: "Distance",
    what: "How many kilometres you covered in the session.",
    how: "Calculated on our server from the GPS positions of your vest. In a match, the break is left out.",
    why: "It shows how much you keep moving to help your team. To compare matches of different length, look at the distance per 90 minutes.",
    area: "endurance",
  },
  top_speed: {
    title: "Top speed",
    what: "The fastest speed you reached in the session.",
    how: "Your vest measures your speed several times per second from the GPS positions.",
    why: "A higher top speed helps you win the race to the ball and get away from your opponent.",
    area: "speed",
  },
  high_intensity: {
    title: "High intensity",
    what: "The distance you ran faster than 14.4 km/h: more than jogging.",
    how: "Every stretch above 14.4 km/h is added up.",
    why: "Modern football is decided by these runs: pressing, getting back and running into space.",
    area: "repeated_sprints",
  },
  sprint_distance: {
    title: "Sprint distance",
    what: "The distance you ran faster than 19.8 km/h: real sprints.",
    how: "Every stretch above 19.8 km/h is added up.",
    why: "It shows how often and how long you can go full speed during a match.",
    area: "repeated_sprints",
  },
  accelerations: {
    title: "Accelerations",
    what: "How often you sped up hard: at least 2 m/s² for about a second.",
    how: "Counted from the change in your speed, measured by the vest.",
    why: "Getting away first, pressing and winning duels start with a quick acceleration.",
    area: "acceleration",
  },
  decelerations: {
    title: "Decelerations",
    what: "How often you slowed down hard: at least 2 m/s² for about a second.",
    how: "Counted from the change in your speed, measured by the vest.",
    why: "Stopping and turning quickly is just as important as speeding up, and it is tough on your legs.",
    area: "acceleration",
  },
  minutes: {
    title: "Minutes",
    what: "How long the session lasted.",
    how: "From the start to the end of the recording. In a match, the break is left out.",
    why: "More minutes give more distance: that is why we also compare per 90 minutes.",
    area: null,
  },
  metres_per_minute: {
    title: "Metres per minute",
    what: "Your distance divided by your minutes.",
    how: "Calculated from the distance and the minutes of the session.",
    why: "A fair way to compare a short and a long session: how busy were you per minute?",
    area: "endurance",
  },
};

const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Number(value));

/** The player's average per match (or per training) for a metric, from his own sessions. */
export function ownAverage(rows: SessionRow[], metric: MetricKey, training: boolean): number | null {
  const list = rows.filter((row) => isTraining(row) === training);
  const values = list
    .map((row) => {
      const minutes = num(row.minutes_played);
      switch (metric) {
        case "distance":
          return num(row.distance_km);
        case "top_speed":
          return num(row.top_speed_kmh);
        case "high_intensity":
          return num(row.high_intensity_distance_km);
        case "sprint_distance":
          return num(row.sprint_distance_km);
        case "accelerations":
          return num(row.accelerations);
        case "minutes":
          return minutes;
        case "metres_per_minute": {
          const km = num(row.distance_km);
          return km !== null && minutes ? (km * 1000) / minutes : null;
        }
        default:
          return null;
      }
    })
    .filter((value): value is number => value !== null && Number.isFinite(value) && value > 0);
  return values.length >= 2 ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
