import { DEFAULT_THEME_ID, THEME_LOG_PREFIX } from "../constants";
import { builtInThemes, nativeMinimalTheme } from "../presets";
import type { ThemeTokenOverrides } from "../schema/tokenSchema";
import type { AppearancePreferences, ResolvedTheme, ResolvedThemeMode, ThemeDefinition } from "../types";
import { deriveAccentTokens } from "./deriveAccent";

function mergeTokenOverrides(...layers: ThemeTokenOverrides[]): ThemeTokenOverrides {
  const result: ThemeTokenOverrides = {};
  for (const layer of layers) {
    for (const group of Object.keys(layer) as Array<keyof ThemeTokenOverrides>) {
      result[group] = { ...(result[group] ?? {}), ...(layer[group] ?? {}) } as never;
    }
  }
  return result;
}

function findTheme(id: string, customThemes: ThemeDefinition[]): ThemeDefinition | undefined {
  return customThemes.find((theme) => theme.id === id)
    ?? builtInThemes.find((theme) => theme.id === id);
}

function resolveDefinition(
  definition: ThemeDefinition,
  customThemes: ThemeDefinition[],
  visited = new Set<string>(),
): ThemeDefinition[] {
  if (visited.has(definition.id)) {
    throw new Error(`Theme inheritance cycle detected at ${definition.id}`);
  }
  visited.add(definition.id);

  if (!definition.extends) return [definition];
  const parent = findTheme(definition.extends, customThemes);
  if (!parent) throw new Error(`Theme ${definition.id} extends missing theme ${definition.extends}`);
  return [...resolveDefinition(parent, customThemes, visited), definition];
}

export function getSystemTheme(): ResolvedThemeMode {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveThemeMode(preferences: AppearancePreferences): ResolvedThemeMode {
  return preferences.mode === "system" ? getSystemTheme() : preferences.mode;
}

export function resolveTheme(
  activeThemeId: string,
  preferences: AppearancePreferences,
  customThemes: ThemeDefinition[],
): ResolvedTheme {
  const mode = resolveThemeMode(preferences);
  let definition = findTheme(activeThemeId, customThemes);
  if (!definition) {
    console.error(`${THEME_LOG_PREFIX} Theme ${activeThemeId} was not found; using ${DEFAULT_THEME_ID}`);
    definition = nativeMinimalTheme;
  }

  try {
    const chain = resolveDefinition(definition, customThemes);
    let tokens = mergeTokenOverrides(...chain.map((theme) => theme.tokens[mode]));
    if (preferences.accentOverride) {
      const surface = tokens.color?.surface ?? (mode === "dark" ? "#191c20" : "#ffffff");
      tokens = mergeTokenOverrides(tokens, deriveAccentTokens(preferences.accentOverride, mode, surface));
    }
    return { definition, mode, tokens };
  } catch (error) {
    console.error(`${THEME_LOG_PREFIX} Failed to resolve theme; using default`, error);
    return { definition: nativeMinimalTheme, mode, tokens: nativeMinimalTheme.tokens[mode] };
  }
}
