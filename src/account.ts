import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import { supabase } from "./supabase";

/*
 * The account settings, read and saved exactly as the website's Settings
 * page does: the same tables and the same database functions.
 */

export type NotificationPreferences = {
  in_app: boolean;
  email: boolean;
  achievement_updates: boolean;
  performance_updates: boolean;
  scouting_updates: boolean;
  platform_updates: boolean;
};

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  in_app: true,
  email: false,
  achievement_updates: true,
  performance_updates: true,
  scouting_updates: true,
  platform_updates: true,
};

export async function loadPreferences(userId: string): Promise<NotificationPreferences> {
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("in_app_notifications, email_notifications, player_activity, development_updates, ranking_updates, discovery_updates")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return DEFAULT_PREFERENCES;
  const d = DEFAULT_PREFERENCES;
  return {
    in_app: data.in_app_notifications ?? d.in_app,
    email: data.email_notifications ?? d.email,
    achievement_updates: data.player_activity ?? d.achievement_updates,
    performance_updates: data.development_updates ?? d.performance_updates,
    scouting_updates: data.ranking_updates ?? d.scouting_updates,
    platform_updates: data.discovery_updates ?? d.platform_updates,
  };
}

export async function savePreferences(userId: string, p: NotificationPreferences) {
  const { error } = await supabase.from("notification_preferences").upsert(
    {
      user_id: userId,
      in_app_notifications: p.in_app,
      email_notifications: p.email,
      player_activity: p.achievement_updates,
      development_updates: p.performance_updates,
      ranking_updates: p.scouting_updates,
      discovery_updates: p.platform_updates,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) throw error;
}

/* The public profile, as on the website's player profile page. */
export type PublicProfile = { enabled: boolean; slug: string | null; dateOfBirth: string | null; guardianName: string; guardianEmail: string };

export async function loadPublicProfile(userId: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("public_profile_enabled, public_slug, date_of_birth, guardian_name, guardian_email")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    enabled: Boolean(data.public_profile_enabled),
    slug: data.public_slug ?? null,
    dateOfBirth: data.date_of_birth ?? null,
    guardianName: data.guardian_name ?? "",
    guardianEmail: data.guardian_email ?? "",
  };
}

export async function setPublicProfile(enable: boolean, guardian: { name: string; email: string; confirms: boolean } | null) {
  const { data, error } = await supabase.rpc("set_public_profile", {
    enable,
    guardian_full_name: guardian ? guardian.name : null,
    guardian_contact_email: guardian ? guardian.email : null,
    guardian_confirms: guardian ? guardian.confirms : false,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export function yearsSince(dateOfBirth: string) {
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let years = today.getFullYear() - birth.getFullYear();
  if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) years -= 1;
  return years;
}

/* The plan: during the pilot everything is open (my_plans, like lib/access). */
export async function loadPlans(): Promise<{ pilotOpen: boolean; plans: string[] }> {
  const { data } = await supabase.rpc("my_plans");
  const raw = (data ?? {}) as { pilot_open?: unknown; plans?: unknown };
  const names: Record<string, string> = { club_pro: "Club Pro", scout_pro: "Scout Pro", player_plus: "Player Plus" };
  const plans = Array.isArray(raw.plans) ? raw.plans.filter((plan): plan is string => typeof plan === "string" && plan in names).map((plan) => names[plan]) : [];
  return { pilotOpen: raw.pilot_open !== false, plans };
}

export async function reportProblem(userId: string, category: string, description: string, page: string) {
  const { error } = await supabase.from("report_problems").insert({ user_id: userId, category, description, page });
  if (error) throw error;
}

/* A copy of everything the platform stores about you, shared as one file. */
export async function downloadMyData() {
  const { data, error } = await supabase.rpc("export_my_data");
  if (error || !data) throw error ?? new Error("empty");
  const file = new File(Paths.cache, `athlete-xcel-my-data-${new Date().toISOString().slice(0, 10)}.json`);
  if (file.exists) file.delete();
  await file.write(JSON.stringify(data, null, 2));
  await shareAsync(file.uri, { mimeType: "application/json" });
}

/* Delete the account like the website: first the uploaded files, then the account itself. */
const BUCKETS = ["athlete-xcel-uploads", "athlete-xcel-files"];

async function listFiles(bucket: string, folder: string): Promise<string[]> {
  const paths: string[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 100, offset });
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const item of data) {
      const path = `${folder}/${item.name}`;
      // Folders have no id in the storage listing.
      if (item.id === null) paths.push(...(await listFiles(bucket, path)));
      else paths.push(path);
    }
    if (data.length < 100) break;
    offset += 100;
  }
  return paths;
}

export async function deleteMyAccount(userId: string, confirm: string) {
  for (const bucket of BUCKETS) {
    const paths = await listFiles(bucket, userId);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
  }
  const { error } = await supabase.rpc("delete_my_account", { confirm });
  if (error) throw error;
  await supabase.auth.signOut().catch(() => undefined);
}
