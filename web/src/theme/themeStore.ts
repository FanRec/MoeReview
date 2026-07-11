import { create } from "zustand";
import {
  DEFAULT_APPEARANCE_PREFERENCES,
  DEFAULT_THEME_ID,
  THEME_HISTORY_LIMIT,
  THEME_PERSIST_DELAY_MS,
  THEME_SAFE_MODE_KEY,
} from "./constants";
import { applyTheme } from "./runtime/applyTheme";
import { resolveTheme } from "./runtime/resolveTheme";
import { appearancePreferencesSchema } from "./schema/themeSchema";
import { themeDefinitionSchema } from "./schema/themeSchema";
import { builtInThemes } from "./presets";
import type { ThemeTokens } from "./schema/tokenSchema";
import { loadThemeState, saveThemeState } from "./storage/themeStorage";
import type {
  AppearancePreferences,
  ResolvedThemeMode,
  ThemeDefinition,
  ThemeMode,
  ThemeStateData,
  ThemeSnapshot,
} from "./types";

interface ThemeStore extends ThemeStateData {
  resolvedMode: ResolvedThemeMode;
  safeMode: boolean;
  future: ThemeSnapshot[];
  setMode: (mode: ThemeMode) => void;
  setActiveTheme: (themeId: string) => void;
  updatePreferences: (preferences: Partial<AppearancePreferences>) => void;
  replaceCustomThemes: (themes: ThemeDefinition[]) => void;
  resetPreferences: () => void;
  createEditableCopy: () => void;
  updateToken: (group: keyof ThemeTokens, key: string, value: string | number) => void;
  resetToken: (group: keyof ThemeTokens, key: string) => void;
  resetTokenGroup: (group: keyof ThemeTokens) => void;
  updateVariant: <Key extends keyof ThemeDefinition["variants"]>(key: Key, value: ThemeDefinition["variants"][Key]) => void;
  updateLayout: <Key extends keyof ThemeDefinition["layout"]>(key: Key, value: ThemeDefinition["layout"][Key]) => void;
  replaceActiveTheme: (definition: unknown) => string | null;
  updateCustomCss: (patch: Pick<ThemeDefinition, "customCss" | "customCssEnabled"> & { customCssGlobal?: boolean }) => void;
  clearCustomCss: () => void;
  undoTheme: () => void;
  redoTheme: () => void;
  deleteActiveTheme: () => void;
  importTheme: (definition: unknown) => string | null;
  restoreSnapshot: (snapshotId: string) => void;
  setSafeMode: (enabled: boolean) => void;
  resetActiveTheme: () => void;
}

const initialState = loadThemeState();
const initialSafeMode = typeof window !== "undefined" && (
  new URLSearchParams(window.location.search).get("safe-theme") === "1"
  || window.localStorage.getItem(THEME_SAFE_MODE_KEY) === "1"
);
const initialResolved = resolveTheme(
  initialState.activeThemeId,
  initialState.preferences,
  initialState.customThemes,
);

function editableTheme(state: ThemeStore): ThemeDefinition {
  const existing = state.customThemes.find((theme) => theme.id === state.activeThemeId);
  if (existing) return existing;
  const source = builtInThemes.find((theme) => theme.id === state.activeThemeId) ?? builtInThemes[0];
  const timestamp = new Date().toISOString();
  return {
    ...source,
    id: `${source.id}-custom-${Date.now().toString(36)}`,
    name: `${source.name} 副本`,
    builtIn: false,
    extends: source.id,
    tokens: {
      light: structuredClone(source.tokens.light),
      dark: structuredClone(source.tokens.dark),
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function snapshotFor(state: ThemeStore): ThemeSnapshot | null {
  const active = state.customThemes.find((theme) => theme.id === state.activeThemeId);
  if (!active) return null;
  return { id: `${active.id}-${Date.now().toString(36)}`, themeId: active.id, createdAt: new Date().toISOString(), definition: structuredClone(active) };
}

function nextHistory(state: ThemeStore): ThemeSnapshot[] {
  const snapshot = snapshotFor(state);
  if (!snapshot) return state.history;
  return [...state.history, snapshot].slice(-THEME_HISTORY_LIMIT);
}

function replaceTheme(themes: ThemeDefinition[], definition: ThemeDefinition): ThemeDefinition[] {
  return [...themes.filter((theme) => theme.id !== definition.id), definition];
}

export const useThemeStore = create<ThemeStore>()((set, get) => ({
  ...initialState,
  resolvedMode: initialResolved.mode,
  safeMode: initialSafeMode,
  future: [],
  setMode: (mode) => set((state) => ({ preferences: { ...state.preferences, mode } })),
  setActiveTheme: (activeThemeId) => {
    const state = get();
    if (state.safeMode && typeof window !== "undefined") {
      window.localStorage.setItem(THEME_SAFE_MODE_KEY, "0");
    }
    set({ activeThemeId, safeMode: false });
  },
  updatePreferences: (patch) => set((state) => {
    const preferences = appearancePreferencesSchema.parse({ ...state.preferences, ...patch });
    return { preferences };
  }),
  replaceCustomThemes: (customThemes) => set({ customThemes }),
  resetPreferences: () => set({ preferences: { ...DEFAULT_APPEARANCE_PREFERENCES } }),
  createEditableCopy: () => {
    const state = get();
    if (state.customThemes.some((theme) => theme.id === state.activeThemeId)) return;
    const draft = editableTheme(state);
    set({ activeThemeId: draft.id, customThemes: [...state.customThemes, draft] });
  },
  updateToken: (group, key, value) => {
    const state = get();
    const draft = editableTheme(state);
    const mode = state.resolvedMode;
    const groupValues = { ...(draft.tokens[mode][group] ?? {}) } as Record<string, unknown>;
    groupValues[key] = value;
    const nextTheme = themeDefinitionSchema.parse({
      ...draft,
      tokens: {
        ...draft.tokens,
        [mode]: { ...draft.tokens[mode], [group]: groupValues },
      },
      updatedAt: new Date().toISOString(),
    }) as ThemeDefinition;
    set({
      activeThemeId: nextTheme.id,
      customThemes: [...state.customThemes.filter((theme) => theme.id !== nextTheme.id), nextTheme],
      history: nextHistory(state), future: [],
    });
  },
  resetToken: (group, key) => {
    const state = get();
    const active = state.customThemes.find((theme) => theme.id === state.activeThemeId);
    if (!active) return;
    const base = builtInThemes.find((theme) => theme.id === active.extends);
    if (!base) return;
    const mode = state.resolvedMode;
    const baseValue = (base.tokens[mode][group] as Record<string, unknown> | undefined)?.[key];
    const groupValues = { ...(active.tokens[mode][group] ?? {}) } as Record<string, unknown>;
    if (baseValue === undefined) delete groupValues[key];
    else groupValues[key] = baseValue;
    const next = themeDefinitionSchema.parse({ ...active, tokens: { ...active.tokens, [mode]: { ...active.tokens[mode], [group]: groupValues } }, updatedAt: new Date().toISOString() }) as ThemeDefinition;
    set({ customThemes: state.customThemes.map((theme) => theme.id === next.id ? next : theme), history: nextHistory(state), future: [] });
  },
  resetTokenGroup: (group) => {
    const state = get();
    const active = state.customThemes.find((theme) => theme.id === state.activeThemeId);
    if (!active) return;
    const base = builtInThemes.find((theme) => theme.id === active.extends);
    if (!base) return;
    const mode = state.resolvedMode;
    const nextModeTokens = { ...active.tokens[mode] };
    const baseGroup = base.tokens[mode][group];
    if (baseGroup === undefined) delete nextModeTokens[group];
    else nextModeTokens[group] = structuredClone(baseGroup) as never;
    const next = themeDefinitionSchema.parse({ ...active, tokens: { ...active.tokens, [mode]: nextModeTokens }, updatedAt: new Date().toISOString() }) as ThemeDefinition;
    set({ customThemes: state.customThemes.map((theme) => theme.id === next.id ? next : theme), history: nextHistory(state), future: [] });
  },
  updateVariant: (key, value) => {
    const state = get();
    const draft = editableTheme(state);
    const next = themeDefinitionSchema.parse({ ...draft, variants: { ...draft.variants, [key]: value }, updatedAt: new Date().toISOString() }) as ThemeDefinition;
    set({ activeThemeId: next.id, customThemes: replaceTheme(state.customThemes, next), history: nextHistory(state), future: [] });
  },
  updateLayout: (key, value) => {
    const state = get();
    const draft = editableTheme(state);
    const next = themeDefinitionSchema.parse({ ...draft, layout: { ...draft.layout, [key]: value }, updatedAt: new Date().toISOString() }) as ThemeDefinition;
    set({ activeThemeId: next.id, customThemes: replaceTheme(state.customThemes, next), history: nextHistory(state), future: [] });
  },
  replaceActiveTheme: (definition) => {
    const state = get();
    const active = state.customThemes.find((theme) => theme.id === state.activeThemeId);
    if (!active) return "内置主题不可直接修改，请先创建副本";
    const result = themeDefinitionSchema.safeParse({
      ...(definition as object),
      id: active.id,
      builtIn: false,
      extends: active.extends,
      createdAt: active.createdAt,
      updatedAt: new Date().toISOString(),
    });
    if (!result.success) {
      return result.error.issues.map((issue) => `${issue.path.join(".") || "theme"}: ${issue.message}`).join("\n");
    }
    const next = result.data as ThemeDefinition;
    set({ customThemes: state.customThemes.map((theme) => theme.id === active.id ? next : theme), history: nextHistory(state), future: [] });
    return null;
  },
  updateCustomCss: (patch) => {
    const state = get();
    const draft = editableTheme(state);
    const next = themeDefinitionSchema.parse({ ...draft, ...patch, updatedAt: new Date().toISOString() }) as ThemeDefinition;
    set({ activeThemeId: next.id, customThemes: replaceTheme(state.customThemes, next), history: nextHistory(state), future: [] });
  },
  clearCustomCss: () => {
    const state = get();
    const active = state.customThemes.find((theme) => theme.id === state.activeThemeId);
    if (!active) return;
    const next = themeDefinitionSchema.parse({ ...active, customCss: "", customCssEnabled: false, updatedAt: new Date().toISOString() }) as ThemeDefinition;
    set({ customThemes: state.customThemes.map((theme) => theme.id === active.id ? next : theme), history: nextHistory(state), future: [] });
  },
  undoTheme: () => {
    const state = get();
    const previous = state.history[state.history.length - 1];
    if (!previous) return;
    const current = snapshotFor(state);
    set({ activeThemeId: previous.themeId, customThemes: replaceTheme(state.customThemes, previous.definition), history: state.history.slice(0, -1), future: current ? [...state.future, current] : state.future });
  },
  redoTheme: () => {
    const state = get();
    const next = state.future[state.future.length - 1];
    if (!next) return;
    const current = snapshotFor(state);
    set({ activeThemeId: next.themeId, customThemes: replaceTheme(state.customThemes, next.definition), history: current ? [...state.history, current].slice(-THEME_HISTORY_LIMIT) : state.history, future: state.future.slice(0, -1) });
  },
  deleteActiveTheme: () => {
    const state = get();
    const active = state.customThemes.find((theme) => theme.id === state.activeThemeId);
    if (!active) return;
    set({ activeThemeId: active.extends && builtInThemes.some((theme) => theme.id === active.extends) ? active.extends : DEFAULT_THEME_ID, customThemes: state.customThemes.filter((theme) => theme.id !== active.id), history: nextHistory(state), future: [] });
  },
  importTheme: (definition) => {
    const state = get();
    const candidate = definition as Partial<ThemeDefinition>;
    const requestedId = candidate.id ?? "imported-theme";
    const idTaken = builtInThemes.some((theme) => theme.id === requestedId) || state.customThemes.some((theme) => theme.id === requestedId);
    const id = idTaken ? `${requestedId}-import-${Date.now().toString(36)}` : requestedId;
    const now = new Date().toISOString();
    const result = themeDefinitionSchema.safeParse({ ...candidate, id, builtIn: false, createdAt: now, updatedAt: now });
    if (!result.success) return result.error.issues.map((issue) => `${issue.path.join(".") || "theme"}: ${issue.message}`).join("\n");
    const imported = result.data as ThemeDefinition;
    set({ activeThemeId: imported.id, customThemes: [...state.customThemes, imported], future: [] });
    return null;
  },
  restoreSnapshot: (snapshotId) => {
    const state = get();
    const snapshot = state.history.find((item) => item.id === snapshotId);
    if (!snapshot) return;
    const current = snapshotFor(state);
    set({ activeThemeId: snapshot.themeId, customThemes: replaceTheme(state.customThemes, snapshot.definition), history: state.history.filter((item) => item.id !== snapshotId), future: current ? [...state.future, current] : state.future });
  },
  setSafeMode: (enabled) => {
    window.localStorage.setItem(THEME_SAFE_MODE_KEY, enabled ? "1" : "0");
    set({ safeMode: enabled });
    applyCurrentTheme();
  },
  resetActiveTheme: () => {
    const state = get();
    const active = state.customThemes.find((theme) => theme.id === state.activeThemeId);
    if (!active) return;
    const baseId = active.extends ?? active.id.split("-custom-")[0];
    set({
      activeThemeId: builtInThemes.some((theme) => theme.id === baseId) ? baseId : DEFAULT_THEME_ID,
      customThemes: state.customThemes.filter((theme) => theme.id !== active.id),
    });
  },
}));

function applyCurrentTheme(): void {
  const state = useThemeStore.getState();
  const resolved = resolveTheme(state.safeMode ? DEFAULT_THEME_ID : state.activeThemeId, state.preferences, state.customThemes);
  if (state.safeMode) {
    resolved.definition = { ...resolved.definition, customCss: "", customCssEnabled: false };
    document.getElementById("moereview-custom-theme-css")?.remove();
  }
  applyTheme(resolved, state.preferences);
  if (state.resolvedMode !== resolved.mode) {
    useThemeStore.setState({ resolvedMode: resolved.mode });
  }
}

let persistTimer: ReturnType<typeof setTimeout> | undefined;
useThemeStore.subscribe((state, previous) => {
  if (
    state.activeThemeId === previous.activeThemeId
    && state.preferences === previous.preferences
    && state.customThemes === previous.customThemes
    && state.history === previous.history
    && state.safeMode === previous.safeMode
  ) return;

  applyCurrentTheme();
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    saveThemeState({
      schemaVersion: 1,
      activeThemeId: state.activeThemeId,
      preferences: state.preferences,
      customThemes: state.customThemes,
      history: state.history,
    });
  }, THEME_PERSIST_DELAY_MS);
});

if (typeof window !== "undefined" && window.matchMedia) {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (useThemeStore.getState().preferences.mode !== "system") return;
    applyCurrentTheme();
  });
}

export function initializeThemeRuntime(): void {
  const state = useThemeStore.getState();
  if (!state.activeThemeId) useThemeStore.setState({ activeThemeId: DEFAULT_THEME_ID });
  const resolved = resolveTheme(state.activeThemeId, state.preferences, state.customThemes);
  if (resolved.definition.id !== state.activeThemeId) {
    useThemeStore.setState({ activeThemeId: resolved.definition.id });
    return;
  }
  applyCurrentTheme();
}
