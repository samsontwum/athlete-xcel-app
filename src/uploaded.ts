import AsyncStorage from "@react-native-async-storage/async-storage";

/*
 * Recordings this phone already uploaded (vest + recording), so the
 * team read skips them and the list can mark them. The platform itself
 * also refuses the same file twice.
 */
const KEY = "athlete-xcel.uploaded-sessions";

export async function loadUploaded(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export async function markUploaded(key: string) {
  const keys = await loadUploaded();
  keys.add(key);
  // A team of 25 vests with 15 recordings each stays well under this.
  await AsyncStorage.setItem(KEY, JSON.stringify([...keys].slice(-1000)));
}
