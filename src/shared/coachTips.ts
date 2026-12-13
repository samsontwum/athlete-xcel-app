/* Copied from the website (lib/coachTips.ts); keep the two the same. */
import { getAgeGroup, type AgeGroup } from "./performanceScore";
import { type ClubContext, type ClubMatch, type ClubPlayer } from "./clubData";
import { t } from "../i18n";

/*
 * Coach tips: what the squad's data says the team could train on.
 *
 * Simple rules, no AI: for each area we check how many players are
 * clearly below what is typical for their age group in the last six
 * weeks. When enough players share the same gap, the matching tip is
 * shown, with the players who would gain most.
 *
 * The "typical" values sit in the middle of the youth research ranges
 * used for the scores. Recalibrate them with the pilot data.
 *
 * The tip texts are training suggestions for coaches, not medical advice.
 * They should be reviewed by a qualified coach.
 */

const DAY = 24 * 3600 * 1000;
const WINDOW_DAYS = 42;
const MIN_PLAYERS = 3;
const MIN_SHARE = 0.4;
/* Below this share of "typical" counts as a gap for physical measures. */
const GAP = 0.85;

export type Typical = { speed: number; distance90: number; hi90: number; sprint90: number; acc90: number };

export const TYPICAL: Record<AgeGroup, Typical> = {
  "Under 13": { speed: 21.5, distance90: 8.5, hi90: 1, sprint90: 0.15, acc90: 20 },
  "13-16": { speed: 24, distance90: 8.75, hi90: 1.5, sprint90: 0.3, acc90: 20 },
  "17-21": { speed: 27, distance90: 9, hi90: 2, sprint90: 0.5, acc90: 20 },
  "22+": { speed: 28, distance90: 9, hi90: 2.5, sprint90: 0.6, acc90: 20 },
  Unknown: { speed: 27, distance90: 9, hi90: 2, sprint90: 0.5, acc90: 20 },
};

export type TipArea =
  | "speed"
  | "endurance"
  | "repeated_sprints"
  | "acceleration";

type TipText = {
  title: string;
  /** Short reason; {n} and {total} are filled in. */
  why: string;
  drills: string[];
  note?: string;
};

export const TIP_TEXTS: Record<TipArea, TipText> = {
  speed: {
    title: "Work on top speed",
    why: "{n} of {total} players reach a lower top speed than is typical for their age.",
    drills: [
      "Short sprints of 10–30 m at full speed, with 1–2 minutes of rest in between.",
      "Flying sprints: 15 m build-up, then 10–20 m as fast as possible.",
      "Races and chase games at the start of training, when legs are fresh.",
    ],
    note: "Speed is trained fresh and with full rest. Keep it short: 6–10 sprints are enough.",
  },
  endurance: {
    title: "Build match endurance",
    why: "{n} of {total} players cover less distance per 90 minutes than is typical for their age.",
    drills: [
      "Small-sided games (4v4 to 6v6) in blocks of 4 minutes, 3–4 blocks.",
      "Possession games on a bigger pitch, so players have to keep moving.",
      "Add one extra running block per week, never several at once.",
    ],
    note: "Build up step by step over several weeks, especially with young players.",
  },
  repeated_sprints: {
    title: "Train repeated high-intensity runs",
    why: "{n} of {total} players run few metres at high speed per 90 minutes.",
    drills: [
      "Transition games: after winning the ball, sprint to attack within 6 seconds.",
      "Repeated sprints: 6 × 20–30 m with 20–30 seconds of rest, 2 series.",
      "Wide games where full backs and wingers must overlap and recover.",
    ],
  },
  acceleration: {
    title: "Practise accelerating and stopping",
    why: "{n} of {total} players make few hard accelerations per 90 minutes.",
    drills: [
      "Reaction starts from different positions (lying, sitting, backwards).",
      "Agility courses with sharp turns and stops.",
      "1v1 duels in small squares, where getting away first wins.",
    ],
    note: "Hard stops are tough on knees and ankles: warm up well and build up slowly.",
  },
};

export type CoachTip = {
  area: TipArea;
  title: string;
  why: string;
  drills: string[];
  note?: string;
  share: number;
  players: { id: string; name: string }[];
};

export type CoachTips =
  | { status: "not_enough_data"; playersWithData: number }
  | { status: "all_good"; playersWithData: number }
  | { status: "tips"; playersWithData: number; tips: CoachTip[] };

function age(dateOfBirth: string | null, now: number) {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth).getTime();
  if (Number.isNaN(birth)) return null;
  return Math.floor((now - birth) / (365.25 * DAY));
}

const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Number(value));

/*
 * Per 90 minutes over the matches that have both the value and minutes.
 * Training sessions are left out: they are not comparable with match norms.
 */
function per90(matches: ClubMatch[], field: keyof ClubMatch) {
  let total = 0;
  let minutes = 0;
  for (const match of matches) {
    if (match.session_type === "training") continue;
    const value = num(match[field]);
    const played = num(match.minutes_played);
    if (value === null || played === null || played < 15) continue;
    total += value;
    minutes += played;
  }
  return minutes >= 30 ? (total / minutes) * 90 : null;
}

type Check = { area: TipArea; measured: boolean; gap: boolean };

function checkPlayer(player: ClubPlayer, matches: ClubMatch[], now: number): Check[] {
  const typical = TYPICAL[getAgeGroup(age(player.date_of_birth, now))];
  const checks: Check[] = [];

  const speeds = matches.map((match) => num(match.top_speed_kmh)).filter((v): v is number => v !== null && v > 0);
  const topSpeed = speeds.length ? Math.max(...speeds) : null;
  checks.push({ area: "speed", measured: topSpeed !== null, gap: topSpeed !== null && topSpeed < typical.speed * GAP });

  const distance = per90(matches, "distance_km");
  checks.push({ area: "endurance", measured: distance !== null, gap: distance !== null && distance < typical.distance90 * GAP });

  const sprint = per90(matches, "sprint_distance_km") ?? per90(matches, "high_intensity_distance_km");
  const sprintTypical = per90(matches, "sprint_distance_km") !== null ? typical.sprint90 : typical.hi90;
  checks.push({ area: "repeated_sprints", measured: sprint !== null, gap: sprint !== null && sprint < sprintTypical * GAP });

  const acc = per90(matches, "accelerations");
  checks.push({ area: "acceleration", measured: acc !== null, gap: acc !== null && acc < typical.acc90 * GAP });

  return checks;
}

export function coachTips(context: ClubContext, now = Date.now()): CoachTips {
  const since = now - WINDOW_DAYS * DAY;
  const perPlayer = context.players
    .map((player) => ({
      player,
      matches: context.matches.filter(
        (match) => match.player_id === player.id && match.match_date && new Date(match.match_date).getTime() >= since
      ),
    }))
    .filter((entry) => entry.matches.length >= 2);

  if (perPlayer.length < MIN_PLAYERS) {
    return { status: "not_enough_data", playersWithData: perPlayer.length };
  }

  const byArea = new Map<TipArea, { measured: number; below: ClubPlayer[] }>();
  for (const { player, matches } of perPlayer) {
    for (const check of checkPlayer(player, matches, now)) {
      if (!check.measured) continue;
      const entry = byArea.get(check.area) ?? { measured: 0, below: [] };
      entry.measured++;
      if (check.gap) entry.below.push(player);
      byArea.set(check.area, entry);
    }
  }

  const tips: CoachTip[] = [];
  for (const [area, entry] of byArea) {
    if (entry.measured < MIN_PLAYERS) continue;
    const share = entry.below.length / entry.measured;
    if (share < MIN_SHARE || entry.below.length < 2) continue;
    const text = TIP_TEXTS[area];
    tips.push({
      area,
      title: t(text.title),
      why: t(text.why, { n: entry.below.length, total: entry.measured }),
      drills: text.drills.map((drill) => t(drill)),
      note: text.note ? t(text.note) : undefined,
      share,
      players: entry.below.map((player) => ({ id: player.id, name: player.full_name ?? t("Player") })),
    });
  }

  tips.sort((a, b) => b.share - a.share);

  return tips.length
    ? { status: "tips", playersWithData: perPlayer.length, tips: tips.slice(0, 2) }
    : { status: "all_good", playersWithData: perPlayer.length };
}
