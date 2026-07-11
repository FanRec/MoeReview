import {
  DEFAULT_THEME_STATE,
  THEME_CORRUPTED_BACKUP_KEY,
  THEME_LOG_PREFIX,
  THEME_STORAGE_KEY,
} from "../constants";
import { migrateLegacyTheme, migrateThemeState } from "../schema/migrations";
import type { ThemeStateData } from "../types";

function cloneDefaultState(): ThemeStateData {
  const prefersReducedMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return {
    ...DEFAULT_THEME_STATE,
    preferences: {
      ...DEFAULT_THEME_STATE.preferences,
      motion: prefersReducedMotion ? "reduced" : DEFAULT_THEME_STATE.preferences.motion,
    },
    customThemes: [],
    history: [],
  };
}

export function loadThemeState(): ThemeStateData {
  if (typeof window === "undefined") return cloneDefaultState();
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw) return migrateThemeState(JSON.parse(raw));

    const legacy = migrateLegacyTheme(window.localStorage);
    return legacy ?? cloneDefaultState();
  } catch (error) {
    console.error(`${THEME_LOG_PREFIX} Failed to load theme state; using defaults`, error);
    if (raw) {
      try { window.localStorage.setItem(THEME_CORRUPTED_BACKUP_KEY, raw); }
      catch (backupError) { console.error(`${THEME_LOG_PREFIX} Failed to preserve corrupted theme backup`, backupError); }
    }
    return cloneDefaultState();
  }
}

export function saveThemeState(state: ThemeStateData): void {
  if (typeof window === "undefined") return;
  try {
    const validated = migrateThemeState(state);
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(validated));
  } catch (error) {
    console.error(`${THEME_LOG_PREFIX} Failed to persist theme state`, error);
  }
}
