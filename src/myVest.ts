import AsyncStorage from "@react-native-async-storage/async-storage";

/*
 * "My vest": the vest this phone reads by default, with a name the
 * player chooses ("Kobe's vest"). The vest code ($ATP-C2130) stays the
 * fixed key; only the name is shown. Kept on the phone for now.
 */
export type MyVest = { id: string; code: string; nickname: string };

const KEY = "athlete-xcel.my-vest";

export async function loadMyVest(): Promise<MyVest | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const value = raw ? (JSON.parse(raw) as Partial<MyVest>) : null;
    return value && typeof value.id === "string" && typeof value.code === "string"
      ? { id: value.id, code: value.code, nickname: typeof value.nickname === "string" ? value.nickname : "" }
      : null;
  } catch {
    return null;
  }
}

export async function saveMyVest(vest: MyVest | null) {
  if (vest) await AsyncStorage.setItem(KEY, JSON.stringify(vest));
  else await AsyncStorage.removeItem(KEY);
}

/*
 * The last battery level the app read from my vest, so Home can show it
 * without connecting. Only a number and a time; nothing about where.
 */
export type BatteryReading = { vestId: string; percent: number; at: number };

const BATTERY_KEY = "athlete-xcel.my-vest-battery";

export async function saveBattery(reading: BatteryReading) {
  await AsyncStorage.setItem(BATTERY_KEY, JSON.stringify(reading)).catch(() => undefined);
}

export async function loadBattery(vestId: string): Promise<BatteryReading | null> {
  try {
    const raw = await AsyncStorage.getItem(BATTERY_KEY);
    const value = raw ? (JSON.parse(raw) as BatteryReading) : null;
    return value && value.vestId === vestId && typeof value.percent === "number" && typeof value.at === "number" ? value : null;
  } catch {
    return null;
  }
}
