import { File } from "expo-file-system";
import { supabase } from "./supabase";
import { parseCareer, type CareerRow, type Strength } from "./shared/playerBio";

/*
 * The player passport, read and saved exactly as the website does
 * (app/player/profile/edit): the same columns, the same photo bucket.
 */
export const PHOTO_BUCKET = "athlete-xcel-uploads";
export const PROFILE_FIELDS =
  "id, full_name, nationality, date_of_birth, place_of_birth, languages, position, secondary_position, preferred_foot, height_cm, weight_kg, current_club, profile_photo_url, bio, strengths, ambition, career, preferred_system, preferred_spot";

export type PlayerProfile = {
  id: string;
  full_name: string | null;
  nationality: string | null;
  date_of_birth: string | null;
  place_of_birth: string | null;
  languages: string[] | null;
  position: string | null;
  secondary_position: string | null;
  preferred_foot: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  current_club: string | null;
  profile_photo_url: string | null;
  bio: string | null;
  strengths: string[] | null;
  ambition: string | null;
  career: unknown;
  preferred_system: string | null;
  preferred_spot: string | null;
};

export type ProfileUpdate = {
  full_name: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  place_of_birth: string | null;
  languages: string[] | null;
  position: string | null;
  secondary_position: string | null;
  preferred_foot: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  bio: string | null;
  strengths: Strength[] | null;
  ambition: string | null;
  career: CareerRow[] | null;
  preferred_system: string | null;
  preferred_spot: string | null;
  profile_photo_url: string | null;
};

export async function loadProfile(userId: string): Promise<PlayerProfile | null> {
  const { data, error } = await supabase.from("profiles").select(PROFILE_FIELDS).eq("id", userId).maybeSingle();
  if (error) throw error;
  return (data as PlayerProfile | null) ?? null;
}

export async function saveProfile(userId: string, update: ProfileUpdate) {
  const { error } = await supabase.from("profiles").update(update).eq("id", userId);
  if (error) throw error;
}

/** Uploads a picked photo and returns its public address. */
export async function uploadPhoto(userId: string, uri: string, mimeType: string | null | undefined) {
  const extension = (mimeType?.split("/")[1] ?? uri.split(".").pop() ?? "jpg").toLowerCase().replace("jpeg", "jpg");
  const path = `${userId}/profile/profile-photo-${Date.now()}.${extension}`;
  // An ArrayBuffer is what supabase-js sends reliably from React Native.
  const bytes = await new File(uri).bytes();
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, body, { cacheControl: "3600", upsert: false, contentType: mimeType || "image/jpeg" });
  if (error) throw error;
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Removes the old photo from storage, when it is one of ours. */
export async function removePhoto(url: string | null) {
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`;
  const index = url?.indexOf(marker) ?? -1;
  if (url && index !== -1) await supabase.storage.from(PHOTO_BUCKET).remove([url.slice(index + marker.length)]);
}

/* "11/02/1987" or "1987-02-11" to "1987-02-11"; null when it is not a real date. */
export function parseBirthDate(text: string): string | null | "invalid" {
  const value = text.trim();
  if (!value) return null;
  let y: number, m: number, d: number;
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const eu = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (eu) [d, m, y] = [Number(eu[1]), Number(eu[2]), Number(eu[3])];
  else return "invalid";
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "invalid";
  if (y < 1940 || date.getTime() > Date.now()) return "invalid";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export const showBirthDate = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");

export { parseCareer };
