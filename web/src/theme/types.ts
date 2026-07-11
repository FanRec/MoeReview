import type { ThemeTokenOverrides } from "./schema/tokenSchema";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedThemeMode = "light" | "dark";
export type Density = "compact" | "comfortable" | "spacious";
export type MotionLevel = "reduced" | "normal" | "expressive";

export interface AppearancePreferences {
  mode: ThemeMode;
  accentOverride: string | null;
  uiScale: number;
  contentScale: number;
  codeScale: number;
  density: Density;
  contentWidth: "narrow" | "standard" | "wide" | number;
  motion: MotionLevel;
}

export interface ThemeVariants {
  navigation: "rail" | "sidebar" | "floating" | "bottom";
  header: "standard" | "minimal" | "hidden";
  content: "document" | "workspace" | "wide";
  cards: "flat" | "outlined" | "filled" | "elevated";
  composer: "docked" | "floating" | "minimal";
}

export interface ThemeLayout {
  navigationSide: "left" | "right";
  navigationWidth?: number;
  contentAlignment: "left" | "center";
  contentMaxWidth?: number;
  composerMaxWidth?: number;
  headerVisible: boolean;
}

export interface ThemeDefinition {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  extends?: string;
  tokens: {
    light: ThemeTokenOverrides;
    dark: ThemeTokenOverrides;
  };
  variants: ThemeVariants;
  layout: ThemeLayout;
  customCss: string;
  customCssEnabled: boolean;
  customCssGlobal?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ThemeStateData {
  schemaVersion: 1;
  activeThemeId: string;
  preferences: AppearancePreferences;
  customThemes: ThemeDefinition[];
  history: ThemeSnapshot[];
}

export interface ThemeSnapshot {
  id: string;
  themeId: string;
  createdAt: string;
  definition: ThemeDefinition;
}

export interface ResolvedTheme {
  definition: ThemeDefinition;
  mode: ResolvedThemeMode;
  tokens: ThemeTokenOverrides;
}
