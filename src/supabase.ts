import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

/*
 * The same Supabase project as the website, with the public (anon) key:
 * the app only sees what the database rules allow the signed-in user.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabaseReady = Boolean(url && anonKey);

export const supabase = createClient(url || "https://invalid.supabase.co", anonKey || "missing", {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/** The website: uploads go through its API, which calculates the numbers. */
export const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://www.athlete-xcel.com";
