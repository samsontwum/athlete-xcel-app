/* Copied from the website (lib/dataTrust.ts); keep the two the same. */
/*
 * How much a session can be trusted, and whether it counts.
 *
 * - Where it came from: the club or the player, and a raw GPS file (the
 *   server calculates the numbers itself) or a table (Excel, CSV, JSON).
 *   A player's own raw GPS files count for matches; tables he makes
 *   himself and his own training files don't.
 * - Automatic checks: numbers a vest cannot produce, odd GPS tracks, and
 *   files that were uploaded before. Those sessions wait for an admin.
 *
 * The same rule lives in the database (public.session_counts), which
 * decides what scouts can see.
 */

export type SessionOrigin = "gps_file" | "table";
export type ReviewStatus = "ok" | "flagged" | "approved" | "rejected";

export type TrustFields = {
  source?: string | null;
  origin?: string | null;
  review_status?: string | null;
  session_type?: string | null;
};

/**
 * A session counts when it is not waiting for review and comes from the
 * club, or is a match from the player's own raw GPS file (read by the
 * server).
 */
export function sessionCounts(row: TrustFields) {
  const source = row.source ?? "player";
  const status = row.review_status ?? "ok";
  const ownMatchFile = row.origin === "gps_file" && (row.session_type ?? "match") === "match";
  return (status === "ok" || status === "approved") && (source !== "player" || ownMatchFile);
}

export type TrustLabel = {
  label: string;
  detail: string;
  tone: "high" | "medium" | "low" | "warning";
};

export function trustLabel(row: TrustFields): TrustLabel {
  if (row.review_status === "rejected") {
    return { label: "Rejected", detail: "Not accepted after review. This session never counts.", tone: "warning" };
  }
  if (row.review_status === "flagged") {
    return { label: "Under review", detail: "The automatic checks found something unusual. It counts once approved.", tone: "warning" };
  }
  if ((row.source ?? "player") === "player") {
    if (row.origin === "gps_file" && row.session_type === "training") {
      return { label: "GPS file · player", detail: "A training from the player's own GPS vest. Only for his own overview: own sessions count for scouts, rankings and awards when they are matches.", tone: "low" };
    }
    if (row.origin === "gps_file") {
      return { label: "GPS file · player", detail: "Calculated by ATHLETE-XCEL from the raw file of the player's own GPS vest. Counts for scouts, rankings and awards.", tone: "high" };
    }
    return { label: "Table · player", detail: "A table the player uploaded himself. Only for his own overview: not shown to scouts, rankings or awards. Upload the raw GPS file to make a session count.", tone: "low" };
  }
  if (row.origin === "gps_file") {
    return { label: "GPS file · club", detail: "Calculated by ATHLETE-XCEL from the raw GPS file, uploaded by the club.", tone: "high" };
  }
  return { label: "Table · club", detail: "Numbers from a spreadsheet or data file, uploaded by the club.", tone: "medium" };
}

export const FLAG_LABELS: Record<string, string> = {
  speed_too_high: "Top speed above 36 km/h",
  minutes_too_high: "More than 150 minutes",
  distance_too_high: "More distance than is possible in this time",
  parts_above_total: "High-intensity or sprint distance above total distance",
  too_many_efforts: "Too many accelerations or decelerations",
  duplicate_file: "This file was uploaded before by someone else",
  gps_irregular_timing: "GPS positions with gaps or irregular timing",
  gps_duration_mismatch: "Session length does not match the GPS track",
  gps_large_area: "GPS track far larger than a football pitch",
  gps_too_smooth: "GPS track too smooth to be a real recording",
  gps_export_file: "Match from a TCX or GPX export: check that it comes from a GPS vest",
};

export function flagLabel(flag: string) {
  return FLAG_LABELS[flag] ?? flag.replace(/_/g, " ");
}

/** SHA-256 fingerprint of a file, to recognise the same file again. */
export async function fileFingerprint(file: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
