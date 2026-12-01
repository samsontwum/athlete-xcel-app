import { supabase } from "./supabase";

/*
 * The daily check-in, the same as on the website (lib/wellness.ts there):
 * four questions from 1 to 5, an optional message for the coach (only
 * when the player shares with his club's staff). Saved through the same
 * database functions, so the rules (who sees what, 4 months) stay there.
 */
export type WellnessKey = "mood" | "sleep" | "energy" | "body";
export type WellnessCheck = { day: string; mood: number; sleep: number; energy: number; body: number; note: string | null };
export type WellnessSettings = { on: boolean; share: boolean };

export const QUESTIONS: { key: WellnessKey; question: string; labels: [string, string, string, string, string] }[] = [
  { key: "mood", question: "How do you feel?", labels: ["Very bad", "Not good", "Okay", "Good", "Great"] },
  { key: "sleep", question: "How did you sleep?", labels: ["Very badly", "Badly", "Okay", "Well", "Very well"] },
  { key: "energy", question: "How fresh are you?", labels: ["Exhausted", "Tired", "Okay", "Fresh", "Very fresh"] },
  { key: "body", question: "How does your body feel?", labels: ["A lot of pain", "Sore", "A bit stiff", "Good", "Top"] },
];

/** Today in Belgium, as the website counts days ("2026-12-01"). */
export function belgianDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function loadWellness(userId: string): Promise<{ settings: WellnessSettings; checks: WellnessCheck[] }> {
  const [{ data: profile }, { data: rows }] = await Promise.all([
    supabase.from("profiles").select("wellness_consent_at, wellness_share_staff").eq("id", userId).maybeSingle(),
    supabase
      .from("wellness_checks")
      .select("day, mood, sleep, energy, body, note")
      .eq("player_id", userId)
      .gte("day", addDays(belgianDay(), -40))
      .order("day", { ascending: false }),
  ]);
  return {
    settings: { on: Boolean(profile?.wellness_consent_at), share: profile?.wellness_share_staff === true },
    checks: (rows ?? []) as WellnessCheck[],
  };
}

export async function setWellness(enabled: boolean, share: boolean) {
  const { error } = await supabase.rpc("set_wellness_settings", { enabled, share_staff: enabled && share });
  if (error) throw error;
}

export async function saveWellness(answers: Record<WellnessKey, number>, note: string | null) {
  const { error } = await supabase.rpc("save_wellness", { ...answers, note });
  if (error) throw error;
}
