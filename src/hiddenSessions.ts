import AsyncStorage from "@react-native-async-storage/async-storage";
import type { VestFile } from "./protocol";
import { recordedMs } from "./download";

/*
 * Sessions the player removed from the list. The vest has no command to
 * delete a recording (the manufacturer's protocol only reads, starts and
 * stops), so the app hides it; the vest overwrites its oldest recordings
 * by itself (it keeps about 15).
 */
const KEY = "athlete-xcel.hidden-sessions";

/** Recordings shorter than this are hidden by default (a press by mistake). */
export const SHORT_SECONDS = 60;

export const sessionKey = (vestId: string, file: VestFile) => `${vestId}:${file.id}:${file.startDateRaw}:${file.startMs}`;

export const durationSeconds = (file: VestFile) => recordedMs(file) / 1000;

export async function loadHidden(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export async function saveHidden(keys: Set<string>) {
  // Keep the list small: the vest holds only a few recordings at a time.
  await AsyncStorage.setItem(KEY, JSON.stringify([...keys].slice(-200)));
}
