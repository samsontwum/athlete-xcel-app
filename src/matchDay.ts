import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { t } from "./i18n";

/*
 * Match day: the player's next match, a checklist for the vest, and
 * reminders on his phone (the evening before, before kick-off, and after
 * the match to read the vest). Everything stays on the phone: the
 * reminders are local notifications, nothing goes to our server.
 */

export type NextMatch = { at: string; ids: string[]; reminders: boolean };

const KEY = "ax.nextMatch";
const CHECKED_KEY = "ax.matchChecklist";
const HOUR = 3600 * 1000;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function loadNextMatch(): Promise<NextMatch | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const match = JSON.parse(raw) as NextMatch;
    // A match that ended more than 6 hours ago is forgotten.
    if (new Date(match.at).getTime() < Date.now() - 6 * HOUR) {
      await clearNextMatch(match);
      return null;
    }
    return match;
  } catch {
    return null;
  }
}

async function allowed() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function schedule(at: Date, title: string, body: string) {
  if (at.getTime() <= Date.now() + 60 * 1000) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: Platform.OS === "android" ? "match" : undefined },
  });
}

/** Saves the next match and plans its reminders. reminders is false when the phone does not allow notifications. */
export async function saveNextMatch(at: Date): Promise<NextMatch> {
  const previous = await loadNextMatch();
  if (previous) await cancel(previous);
  const ids: string[] = [];
  let reminders = false;
  try {
    reminders = await allowed();
    if (reminders) {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("match", { name: t("Match day"), importance: Notifications.AndroidImportance.DEFAULT });
      }
      const evening = new Date(at);
      evening.setDate(evening.getDate() - 1);
      evening.setHours(19, 0, 0, 0);
      const plans: [Date, string, string][] = [
        [evening, t("Match tomorrow"), t("Charge your vest tonight, so it is full for the match.")],
        [new Date(at.getTime() - 75 * 60 * 1000), t("Match soon"), t("Turn your vest on outside and wait for the blue light before you start the recording.")],
        [new Date(at.getTime() + 2 * HOUR), t("Read your vest"), t("Stop the recording with a short press, then read your vest in the app and upload your match.")],
      ];
      for (const [when, title, body] of plans) {
        const id = await schedule(when, title, body);
        if (id) ids.push(id);
      }
    }
  } catch {
    reminders = false;
  }
  const match: NextMatch = { at: at.toISOString(), ids, reminders };
  await AsyncStorage.setItem(KEY, JSON.stringify(match));
  return match;
}

async function cancel(match: NextMatch) {
  for (const id of match.ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Already shown or gone.
    }
  }
}

export async function clearNextMatch(match?: NextMatch | null) {
  const current = match ?? (await loadNextMatch());
  if (current) await cancel(current);
  await AsyncStorage.multiRemove([KEY, CHECKED_KEY]);
}

export async function loadChecked(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(CHECKED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export async function saveChecked(checked: string[]) {
  await AsyncStorage.setItem(CHECKED_KEY, JSON.stringify(checked));
}
