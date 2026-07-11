import {
  DEFAULT_THEME_STATE,
  LEGACY_THEME_STORAGE_KEY,
  THEME_LOG_PREFIX,
} from "../constants";
import type { ThemeMode, ThemeStateData } from "../types";
import { themeStateSchema } from "./themeSchema";

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}
export function migrateThemeState(value: unknown): ThemeStateData {
  const result = themeStateSchema.safeParse(value);
  if (result.success) return result.data as ThemeStateData;

  throw new Error(`Unsupported or invalid theme state: ${result.error.message}`);
}

export function migrateLegacyTheme(storage: Storage): ThemeStateData | null {
  try {
    const mode = storage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (!isThemeMode(mode)) return null;

    return {
      ...DEFAULT_THEME_STATE,
      preferences: { ...DEFAULT_THEME_STATE.preferences, mode },
    };
  } catch (error) {
    console.error(`${THEME_LOG_PREFIX} Failed to read legacy theme preference`, error);
    return null;
  }
}
