import * as Location from "expo-location";

/*
 * Finding a place by name for the field map ("KSVK Maldegem",
 * "Sportpark Knesselare", a street). First OpenStreetMap (it knows sports
 * grounds and club names), then the phone's own address search. Sent:
 * the typed text and, to prefer nearby results, a rough area around the
 * player (rounded to half a degree, tens of kilometres), never his position.
 */
export type Place = { label: string; detail: string; latitude: number; longitude: number };

const OSM = "https://nominatim.openstreetmap.org/search";

async function openStreetMap(query: string, near: { latitude: number; longitude: number } | null): Promise<Place[]> {
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "6", addressdetails: "0" });
  if (near) {
    // Prefer results around the player, without excluding the rest. The centre is
    // rounded to half a degree, so the request never carries his exact position.
    const d = 0.75;
    const lat = Math.round(near.latitude * 2) / 2;
    const lon = Math.round(near.longitude * 2) / 2;
    params.set("viewbox", `${lon - d},${lat + d},${lon + d},${lat - d}`);
  }
  const response = await fetch(`${OSM}?${params.toString()}`, {
    headers: { "User-Agent": "ATHLETE-XCEL app (https://www.athlete-xcel.com)", Accept: "application/json" },
  });
  if (!response.ok) return [];
  const rows = (await response.json()) as { display_name?: string; name?: string; lat?: string; lon?: string }[];
  return rows.flatMap((row) => {
    const latitude = Number(row.lat);
    const longitude = Number(row.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    const parts = (row.display_name ?? "").split(",").map((p) => p.trim());
    return [{ label: row.name || parts[0] || query, detail: parts.slice(1, 4).join(", "), latitude, longitude }];
  });
}

async function phone(query: string): Promise<Place[]> {
  const found = await Location.geocodeAsync(query);
  return found.slice(0, 3).map((p) => ({ label: query, detail: "", latitude: p.latitude, longitude: p.longitude }));
}

export async function searchPlaces(query: string, near: { latitude: number; longitude: number } | null): Promise<Place[]> {
  const text = query.trim();
  if (text.length < 3) return [];
  const osm = await openStreetMap(text, near).catch(() => [] as Place[]);
  if (osm.length) return osm;
  return phone(text).catch(() => []);
}
