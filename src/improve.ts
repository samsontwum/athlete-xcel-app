import { TYPICAL } from "./shared/coachTips";
import { getAgeGroup, type AgeGroup } from "./shared/performanceScore";
import { isTraining, type SessionRow } from "./sessions";

/*
 * Exercises to improve, for the player himself. We look at his own
 * matches of the last weeks and compare them with what is typical for
 * his age group (the same reference values as the coach tips). The
 * areas where he is furthest below come first: those are his focus.
 *
 * The exercises are training ideas, not medical advice. They should be
 * reviewed by a qualified coach before the app goes public.
 */

export type Area = "speed" | "endurance" | "repeated_sprints" | "acceleration";
export const AREAS: Area[] = ["speed", "endurance", "repeated_sprints", "acceleration"];

/** Three dose levels: under 13, 13 to 16, 17 and older. */
export type Level = 0 | 1 | 2;

export type Exercise = { title: string; how: string; dose: [string, string, string] };

export type AreaText = {
  title: string;
  /** Short call to action on the Home card, e.g. "Work on your fitness". */
  workOn: string;
  /** The player against his age group, in plain words: {value} and {typical}. */
  compare: string;
  why: string;
  note: string;
  exercises: Exercise[];
};

export const AREA_TEXTS: Record<Area, AreaText> = {
  speed: {
    title: "Speed",
    workOn: "Work on your speed",
    compare: "Your top speed: {value}. Players your age: about {typical}.",
    why: "Your top speed is the fastest you ran. Speed helps you win the race to the ball.",
    note: "Train speed when you are fresh, right after the warm-up, with full rest between sprints.",
    exercises: [
      {
        title: "Sprints with a run-up",
        how: "Jog 15 m to build up, then sprint 20 m as fast as you can. Walk back slowly.",
        dose: ["4 sprints, twice a week", "6 sprints, twice a week", "6 to 8 sprints, twice a week"],
      },
      {
        title: "Starts from different positions",
        how: "Start lying down, sitting or facing backwards, get up and sprint 10 m. Rest until you feel fresh again.",
        dose: ["6 starts", "8 starts", "8 to 10 starts"],
      },
      {
        title: "Sprint races with a friend",
        how: "Race a friend over 20 to 30 m. Give the slower one a small head start, so every race is close.",
        dose: ["5 races", "6 races", "6 to 8 races"],
      },
    ],
  },
  endurance: {
    title: "Fitness",
    workOn: "Work on your fitness",
    compare: "You run {value} per match. Players your age run about {typical}.",
    why: "Distance per 90 minutes shows how much you keep moving during a match, in attack and in defence.",
    note: "Build up step by step: add a little each week, never a lot at once.",
    exercises: [
      {
        title: "4 times 4 minutes of running",
        how: "Run 4 minutes at a pace where you can only say a few words, then walk or jog 3 minutes. Repeat.",
        dose: ["2 × 3 minutes, once a week", "3 × 4 minutes, once a week", "4 × 4 minutes, once a week"],
      },
      {
        title: "Small-sided games",
        how: "Play 3 against 3 or 4 against 4 on a small pitch, in blocks of 4 minutes with 2 minutes of rest.",
        dose: ["3 blocks", "4 blocks", "4 to 5 blocks"],
      },
      {
        title: "Easy run",
        how: "Run at an easy pace where you can still talk.",
        dose: ["Not needed: play and move a lot", "20 to 25 minutes", "30 to 40 minutes"],
      },
    ],
  },
  repeated_sprints: {
    title: "Keep sprinting",
    workOn: "Work on your sprints",
    compare: "You sprint {value} per match. Players your age: about {typical}.",
    why: "Metres at sprint speed per 90 minutes show how often you can go full speed, again and again.",
    note: "Stop when your sprints get clearly slower: quality first.",
    exercises: [
      {
        title: "30 metres there and back",
        how: "Sprint 30 m, rest 25 seconds, sprint back. Rest 3 minutes between sets.",
        dose: ["1 set of 4 sprints", "2 sets of 6 sprints", "2 to 3 sets of 6 sprints"],
      },
      {
        title: "Box to box",
        how: "Run from one penalty box to the other at a fast pace, not a full sprint. Walk back to recover.",
        dose: ["4 runs", "6 runs", "8 runs"],
      },
      {
        title: "Transition",
        how: "In small games at training: when the ball changes team, sprint forward or back for 5 seconds right away.",
        dose: ["Every time the ball changes team", "Every time the ball changes team", "Every time the ball changes team"],
      },
    ],
  },
  acceleration: {
    title: "Quick starts and stops",
    workOn: "Work on quick starts and stops",
    compare: "You make {value} quick starts per match. Players your age: about {typical}.",
    why: "Accelerations per 90 minutes count how often you speed up hard: to get away, to press or to win a duel.",
    note: "Hard stops are tough on knees and ankles: warm up well and build up slowly.",
    exercises: [
      {
        title: "5-10-5 shuttle",
        how: "Put three cones 5 m apart. Run 5 m to one side, 10 m to the other side and 5 m back to the middle.",
        dose: ["4 times", "6 times", "6 to 8 times"],
      },
      {
        title: "Reaction starts",
        how: "A friend claps or calls a direction: start at once and sprint 5 to 10 m that way.",
        dose: ["6 starts", "8 starts", "10 starts"],
      },
      {
        title: "1 against 1 in a small square",
        how: "In a square of 10 by 10 m, try to get past a friend with the ball, or win it back.",
        dose: ["4 rounds of 30 seconds", "6 rounds of 30 seconds", "6 to 8 rounds of 30 seconds"],
      },
    ],
  },
};

export const WARM_UP = "Always warm up for 10 minutes first: easy running, mobility and a few short accelerations.";
export const NOT_MEDICAL = "These are training ideas, not medical advice. Pain? Stop and talk to your coach.";

const DAY = 24 * 3600 * 1000;

export function ageOf(dateOfBirth: string | null | undefined, now = Date.now()) {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth).getTime();
  return Number.isNaN(birth) ? null : Math.floor((now - birth) / (365.25 * DAY));
}

export function ageGroupOf(dateOfBirth: string | null | undefined): AgeGroup {
  return getAgeGroup(ageOf(dateOfBirth));
}

export function levelOf(dateOfBirth: string | null | undefined): Level {
  const age = ageOf(dateOfBirth);
  if (age === null) return 2;
  return age < 13 ? 0 : age < 17 ? 1 : 2;
}

export type Focus = {
  area: Area;
  /** The player's value: km/h for speed, per 90 minutes for the others. */
  value: number;
  typical: number;
  /** value / typical: below 1 is below what is typical for his age. */
  ratio: number;
};

const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Number(value));

function per90(matches: SessionRow[], field: keyof SessionRow) {
  let total = 0;
  let minutes = 0;
  for (const match of matches) {
    const value = num(match[field]);
    const played = num(match.minutes_played);
    if (value === null || !Number.isFinite(value) || played === null || played < 15) continue;
    total += value;
    minutes += played;
  }
  return minutes >= 30 ? (total / minutes) * 90 : null;
}

/** The player's matches of the last 8 weeks (or 6 months when there are too few), compared with his age group. */
export function playerFocus(rows: SessionRow[], dateOfBirth: string | null | undefined, now = Date.now()): Focus[] | null {
  const matches = rows.filter((row) => !isTraining(row) && row.match_date && (num(row.minutes_played) ?? 0) >= 15);
  const since = (days: number) => matches.filter((row) => new Date(row.match_date as string).getTime() >= now - days * DAY);
  let recent = since(56);
  if (recent.length < 2) recent = since(183);
  if (recent.length < 2) return null;

  const typical = TYPICAL[ageGroupOf(dateOfBirth)];
  const found: Focus[] = [];
  const speeds = recent.map((row) => num(row.top_speed_kmh)).filter((v): v is number => v !== null && v > 0);
  if (speeds.length) found.push({ area: "speed", value: Math.max(...speeds), typical: typical.speed, ratio: Math.max(...speeds) / typical.speed });
  const distance = per90(recent, "distance_km");
  if (distance !== null) found.push({ area: "endurance", value: distance, typical: typical.distance90, ratio: distance / typical.distance90 });
  const sprint = per90(recent, "sprint_distance_km");
  if (sprint !== null) found.push({ area: "repeated_sprints", value: sprint, typical: typical.sprint90, ratio: sprint / typical.sprint90 });
  const acc = per90(recent, "accelerations");
  if (acc !== null) found.push({ area: "acceleration", value: acc, typical: typical.acc90, ratio: acc / typical.acc90 });
  return found.length ? found.sort((a, b) => a.ratio - b.ratio) : null;
}
