import AsyncStorage from "@react-native-async-storage/async-storage";
import { frameOf, metres, type Corners, type LatLon } from "./pitch";
import { supabase } from "./supabase";

/*
 * Fields (pitches): four corners marked on the satellite map, a name and
 * the size worked out from the corners.
 *
 * - My own fields are kept on the phone only.
 * - Club fields are shared by the club's owner or staff with the whole
 *   squad (table club_fields). The phone keeps a copy, so they also work
 *   at the pitch without internet.
 * These are corners of a pitch, never positions of a player.
 */
export type { Corners, LatLon } from "./pitch";
export { frameOf, sizeProblem, LENGTH_RANGE, WIDTH_RANGE } from "./pitch";
export type Field = {
  id: string;
  name: string;
  corners: Corners;
  lengthM: number;
  widthM: number;
  createdAt: string;
  /** Set for a field the club shares with its squad. */
  clubId?: string | null;
};

const KEY = "athlete-xcel.fields";
const CLUB_KEY = "athlete-xcel.clubFields";

export function makeField(name: string, corners: Corners): Field {
  const { lengthM, widthM } = frameOf(corners);
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim(),
    corners,
    lengthM,
    widthM,
    createdAt: new Date().toISOString(),
  };
}

export async function loadFields(): Promise<Field[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as Field[]) : [];
    return Array.isArray(list) ? list.filter((f) => f && f.corners && typeof f.name === "string") : [];
  } catch {
    return [];
  }
}

export async function saveFields(fields: Field[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(fields));
}

/** The saved field nearest to where the session was played (within 250 m), if any. */
export function nearestField(fields: Field[], points: LatLon[]): Field | null {
  if (!points.length || !fields.length) return null;
  const sorted = (key: keyof LatLon) => [...points].map((p) => p[key]).sort((a, b) => a - b);
  const middle = { latitude: sorted("latitude")[points.length >> 1], longitude: sorted("longitude")[points.length >> 1] };
  let best: { field: Field; d: number } | null = null;
  for (const field of fields) {
    const d = metres(frameOf(field.corners).centre, middle);
    if (d <= 250 && (!best || d < best.d)) best = { field, d };
  }
  return best?.field ?? null;
}

/** The club of the signed-in account, and whether he may manage its fields (owner or staff). */
export type MyClub = { clubId: string; staff: boolean };

export async function loadMyClub(): Promise<MyClub | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data, error } = await supabase.from("club_members").select("club_id, role").eq("user_id", userId);
  if (error || !data?.length) return null;
  const rows = data as { club_id: string; role: string }[];
  const staff = rows.find((row) => row.role === "owner" || row.role === "staff");
  const row = staff ?? rows[0];
  return { clubId: row.club_id, staff: !!staff };
}

type ClubFieldRow = { id: string; club_id: string; name: string; corners: Corners; length_m: number; width_m: number; created_at: string };

const fromRow = (row: ClubFieldRow): Field => ({
  id: row.id,
  name: row.name,
  corners: row.corners,
  lengthM: Number(row.length_m),
  widthM: Number(row.width_m),
  createdAt: row.created_at,
  clubId: row.club_id,
});

async function cachedClubFields(): Promise<Field[]> {
  try {
    const raw = await AsyncStorage.getItem(CLUB_KEY);
    const list = raw ? (JSON.parse(raw) as Field[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** The fields of my club(s). Without internet: the copy from the last time. */
export async function loadClubFields(): Promise<Field[]> {
  const { data, error } = await supabase
    .from("club_fields")
    .select("id, club_id, name, corners, length_m, width_m, created_at")
    .order("name");
  if (error || !data) return cachedClubFields();
  const list = (data as ClubFieldRow[]).map(fromRow);
  await AsyncStorage.setItem(CLUB_KEY, JSON.stringify(list));
  return list;
}

/** Club fields first, then my own: for choosing the field of a session. */
export async function loadAllFields(): Promise<Field[]> {
  const [club, own] = await Promise.all([loadClubFields(), loadFields()]);
  return [...club, ...own];
}

/** Shares a field with the squad. Returns the saved field, or an error text (English, for t()). */
export async function shareField(field: Field, clubId: string): Promise<Field | string> {
  const { data, error } = await supabase
    .from("club_fields")
    .insert({
      club_id: clubId,
      name: field.name.trim().slice(0, 60),
      corners: field.corners,
      length_m: Math.round(field.lengthM * 10) / 10,
      width_m: Math.round(field.widthM * 10) / 10,
    })
    .select("id, club_id, name, corners, length_m, width_m, created_at")
    .single();
  if (error || !data) {
    return error?.message.includes("row-level security")
      ? "Your club already has 20 fields, or you may not share fields for this club."
      : "Could not share the field. Check your internet connection.";
  }
  await loadClubFields();
  return fromRow(data as ClubFieldRow);
}

export async function deleteClubField(id: string): Promise<boolean> {
  const { error } = await supabase.from("club_fields").delete().eq("id", id);
  if (error) return false;
  await loadClubFields();
  return true;
}
