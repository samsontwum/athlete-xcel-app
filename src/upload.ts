import { File, Paths } from "expo-file-system";
import { gzip } from "pako";
import { SITE_URL, supabase } from "./supabase";
import { appendMatchDetails, type MatchDetails } from "./shared/matchDetails";
import type { FootballClub } from "./shared/footballClubs";

/*
 * Sends one session to the platform, exactly like a raw file uploaded on
 * the website: the server reads the positions and calculates everything.
 */
export type UploadResult = { ok: true; date: string | null; id: number | null } | { ok: false; error: string };

/**
 * playerId: whose session it is; a trainer uploads for a player of his club (the server checks it).
 * match: the optional answers for a match (opponent, result, position, own mark and note).
 */
export async function uploadSession(
  json: object,
  sessionType: "match" | "training",
  playerId?: string,
  match?: { opponent: FootballClub | null; details: MatchDetails }
): Promise<UploadResult> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { ok: false, error: "signin" };

  // A session at 10 positions per second is several MB of text: send it zipped,
  // as the website does (the server unzips it).
  const file = new File(Paths.cache, `session-${Date.now()}.json.gz`);
  await file.write(gzip(JSON.stringify(json)));

  const form = new FormData();
  // An expo-file-system File is a Blob, which the app's fetch can send as a file part.
  form.append("file", file as unknown as Blob, "session.json.gz");
  form.append("encoding", "gzip");
  form.append("playerId", playerId ?? session.user.id);
  form.append("sessionType", sessionType);
  if (sessionType === "match" && match) {
    if (match.opponent) {
      form.append("opponentClubId", match.opponent.id);
      form.append("opponent", match.opponent.name);
    }
    appendMatchDetails(form, match.details);
  }

  try {
    const response = await fetch(`${SITE_URL}/api/gps-session`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: form,
    });
    const body = (await response.json().catch(() => null)) as { error?: string; session?: { id?: number; match_date?: string } } | null;
    if (!response.ok) return { ok: false, error: body?.error ?? `HTTP ${response.status}` };
    return { ok: true, date: body?.session?.match_date ?? null, id: body?.session?.id ?? null };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    try {
      file.delete();
    } catch {
      // A leftover temp file is harmless.
    }
  }
}
