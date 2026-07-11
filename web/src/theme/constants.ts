import type { AppearancePreferences, ThemeStateData } from "./types";

export const THEME_SCHEMA_VERSION = 1 as const;
export const DEFAULT_THEME_ID = "native-minimal";
export const THEME_STORAGE_KEY = "moereview-theme-state";
export const LEGACY_THEME_STORAGE_KEY = "examforge-theme";
export const THEME_PERSIST_DELAY_MS = 200;
export const THEME_LOG_PREFIX = "[theme]";
export const THEME_SAFE_MODE_KEY = "moereview-theme-safe-mode";
export const THEME_CORRUPTED_BACKUP_KEY = "moereview-theme-corrupted-backup";
export const THEME_HISTORY_LIMIT = 20;

export const DEFAULT_APPEARANCE_PREFERENCES: AppearancePreferences = {
  mode: "system",
  accentOverride: null,
  uiScale: 1,
  contentScale: 1,
  codeScale: 1,
  density: "comfortable",
  contentWidth: "standard",
  motion: "normal",
};

export const DEFAULT_THEME_STATE: ThemeStateData = {
  schemaVersion: THEME_SCHEMA_VERSION,
  activeThemeId: DEFAULT_THEME_ID,
  preferences: DEFAULT_APPEARANCE_PREFERENCES,
  customThemes: [],
  history: [],
};
