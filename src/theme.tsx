import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/*
 * The look of the app in one place. Light and dark, chosen by the player
 * (or following the phone). When the branding changes, only the colours
 * here and the icons in assets/ change.
 */
export type Palette = {
  green: string;
  gold: string;
  ink: string;
  muted: string;
  line: string;
  card: string;
  canvas: string;
  error: string;
  onGreen: string;
};

const light: Palette = {
  green: "#0b7a44",
  gold: "#8a6400",
  ink: "#111111",
  muted: "#6b6556",
  line: "#e7e2d4",
  card: "#ffffff",
  canvas: "#f6f5f0",
  error: "#b42318",
  onGreen: "#ffffff",
};

const dark: Palette = {
  green: "#2fb36d",
  gold: "#e0b34a",
  ink: "#f0efec",
  muted: "#a8a69c",
  line: "#2f302c",
  card: "#1b1c1a",
  canvas: "#121311",
  error: "#ff6b5e",
  onGreen: "#0d0d0c",
};

export const RADIUS = 16;

export type ThemeMode = "system" | "light" | "dark";
const KEY = "athlete-xcel.theme";

const ThemeContext = createContext<{ c: Palette; dark: boolean; mode: ThemeMode; setMode: (mode: ThemeMode) => void }>({
  c: light,
  dark: false,
  mode: "system",
  setMode: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((value) => {
      if (value === "light" || value === "dark" || value === "system") setModeState(value);
    });
  }, []);

  const value = useMemo(() => {
    const isDark = mode === "dark" || (mode === "system" && system === "dark");
    return {
      c: isDark ? dark : light,
      dark: isDark,
      mode,
      setMode: (next: ThemeMode) => {
        setModeState(next);
        AsyncStorage.setItem(KEY, next).catch(() => undefined);
      },
    };
  }, [mode, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
