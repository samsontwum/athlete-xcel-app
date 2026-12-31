import { File, Paths } from "expo-file-system";
import { gzip } from "pako";
import { SITE_URL, supabase } from "./supabase";
import { appendMatchDetails, type MatchDetails } from "./shared/matchDetails";
import type { FootballClub } from "./shared/footballClubs";

/*
 * Sends one session to the platform, exactly like a raw file uploaded on
 * the website: the server reads the positions and calculates everything.
 */
type UploadResult = { ok: true; date: string | null; id: number | null } | { ok: false; error: string };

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
  // A session at 10 positions per second is several MB of text: send it zipped,
  // as the website does (the server unzips it).
  return send(gzip(JSON.stringify(json)), sessionType, playerId, match);
}

/**
 * A GPS file from another vest's app (GPX or TCX), picked on the phone.
 * The server reads it like the website does; a match from it waits for an admin check.
 */
export async function uploadFile(
  uri: string,
  sessionType: "match" | "training",
  match?: { opponent: FootballClub | null; details: MatchDetails }
): Promise<UploadResult> {
  let bytes: Uint8Array;
  try {
    bytes = await new File(uri).bytes();
  } catch {
    return { ok: false, error: "The file could not be opened. Choose it again." };
  }
  return send(gzip(bytes), sessionType, undefined, match);
}

async function send(
  zipped: Uint8Array,
  sessionType: "match" | "training",
  playerId?: string,
  match?: { opponent: FootballClub | null; details: MatchDetails }
): Promise<UploadResult> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { ok: false, error: "signin" };

  const file = new File(Paths.cache, `session-${Date.now()}.gz`);
  await file.write(zipped);

  const form = new FormData();
  // An expo-file-system File is a Blob, which the app's fetch can send as a file part.
  form.append("file", file as unknown as Blob, "session.gz");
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
    const body = (await response.json().catch(() => null)) as { error?: string; reason?: string; session?: { id?: number; match_date?: string } } | null;
    if (!response.ok && body?.reason === "gps_format") {
      return { ok: false, error: "This GPS file could not be read. Upload a raw session file, or a TCX or GPX file with GPS positions." };
    }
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
