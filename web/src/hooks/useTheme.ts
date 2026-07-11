import { useCallback } from "react";
import { useThemeStore } from "../theme/themeStore";
import type { ResolvedThemeMode, ThemeMode } from "../theme/types";

export type Theme = ThemeMode;
export type ResolvedTheme = ResolvedThemeMode;

export function useTheme() {
  const theme = useThemeStore((state) => state.preferences.mode);
  const resolvedTheme = useThemeStore((state) => state.resolvedMode);
  const setMode = useThemeStore((state) => state.setMode);
  const setTheme = useCallback((next: Theme) => setMode(next), [setMode]);
  const toggleTheme = useCallback(() => {
    setMode(useThemeStore.getState().resolvedMode === "dark" ? "light" : "dark");
  }, [setMode]);

  return { theme, resolvedTheme, setTheme, toggleTheme };
}
