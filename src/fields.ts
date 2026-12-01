import AsyncStorage from "@react-native-async-storage/async-storage";
import { frameOf, metres, type Corners, type LatLon } from "./pitch";

/*
 * Fields (pitches): four corners marked on the satellite map, a name and
 * the size worked out from the corners. Kept on the phone.
 */
export type { Corners, LatLon } from "./pitch";
export { frameOf, sizeProblem, LENGTH_RANGE, WIDTH_RANGE } from "./pitch";
export type Field = { id: string; name: string; corners: Corners; lengthM: number; widthM: number; createdAt: string };

const KEY = "athlete-xcel.fields";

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
