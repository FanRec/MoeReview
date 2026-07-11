import type { ThemeTokens, ThemeTokenOverrides } from "../schema/tokenSchema";
import type { AppearancePreferences, ResolvedTheme } from "../types";

export const TOKEN_VARIABLES: {
  [Group in keyof ThemeTokens]: Record<keyof ThemeTokens[Group], string>;
} = {
  color: {
    page: "--mr-color-page", pageSecondary: "--mr-color-page-secondary", surface: "--mr-color-surface",
    surfaceMuted: "--mr-color-surface-muted", surfaceRaised: "--mr-color-surface-raised",
    surfaceTranslucent: "--mr-color-surface-translucent", overlay: "--mr-color-overlay",
    navigation: "--mr-color-navigation", navigationText: "--mr-color-navigation-text", text: "--mr-color-text",
    textSecondary: "--mr-color-text-secondary", textTertiary: "--mr-color-text-tertiary",
    textInverse: "--mr-color-text-inverse", border: "--mr-color-border", borderStrong: "--mr-color-border-strong",
    accent: "--mr-color-accent", accentHover: "--mr-color-accent-hover", accentSoft: "--mr-color-accent-soft",
    accentSofter: "--mr-color-accent-softer", focus: "--mr-color-focus", success: "--mr-color-success",
    successSoft: "--mr-color-success-soft", warning: "--mr-color-warning", warningSoft: "--mr-color-warning-soft",
    danger: "--mr-color-danger", dangerSoft: "--mr-color-danger-soft", info: "--mr-color-info",
    infoSoft: "--mr-color-info-soft", selection: "--mr-color-selection",
    codeBackground: "--mr-color-code-background", codeText: "--mr-color-code-text", codeMuted: "--mr-color-code-muted",
  },
  font: {
    ui: "--mr-font-ui", content: "--mr-font-content", heading: "--mr-font-heading", code: "--mr-font-code",
    weightRegular: "--mr-font-weight-regular", weightMedium: "--mr-font-weight-medium", weightStrong: "--mr-font-weight-strong",
    lineHeightUi: "--mr-font-line-height-ui", lineHeightContent: "--mr-font-line-height-content",
    headingScale: "--mr-font-heading-scale", uiScale: "--mr-font-ui-scale", contentScale: "--mr-font-content-scale",
    codeScale: "--mr-font-code-scale",
  },
  radius: {
    control: "--mr-radius-control", card: "--mr-radius-card", panel: "--mr-radius-panel",
    overlay: "--mr-radius-overlay", full: "--mr-radius-full",
  },
  space: {
    scale: "--mr-space-scale", xs: "--mr-space-xs", sm: "--mr-space-sm", md: "--mr-space-md",
    lg: "--mr-space-lg", xl: "--mr-space-xl",
  },
  size: {
    controlHeight: "--mr-size-control-height", headerHeight: "--mr-size-header-height",
    navigationWidth: "--mr-size-navigation-width", contentMaxWidth: "--mr-size-content-max-width",
    proseMaxWidth: "--mr-size-prose-max-width", composerMaxWidth: "--mr-size-composer-max-width",
  },
  effect: {
    borderWidth: "--mr-effect-border-width", shadowCard: "--mr-effect-shadow-card",
    shadowFloating: "--mr-effect-shadow-floating", shadowOverlay: "--mr-effect-shadow-overlay",
    shadowComposer: "--mr-effect-shadow-composer", focusRing: "--mr-effect-shadow-focus",
    blurSurface: "--mr-effect-blur-surface", surfaceOpacity: "--mr-effect-surface-opacity",
    backgroundImage: "--mr-effect-background-image", backgroundOverlay: "--mr-effect-background-overlay",
  },
  motion: {
    durationFast: "--mr-motion-duration-fast", durationNormal: "--mr-motion-duration-normal",
    durationSlow: "--mr-motion-duration-slow", durationSlower: "--mr-motion-duration-slower",
    easingStandard: "--mr-motion-easing-standard", easingExpressive: "--mr-motion-easing-expressive",
    easingSpring: "--mr-motion-easing-spring",
  },
};

let appliedVariables = new Set<string>();

function applyTokens(root: HTMLElement, tokens: ThemeTokenOverrides): void {
  const nextVariables = new Set<string>();
  for (const group of Object.keys(tokens) as Array<keyof ThemeTokens>) {
    const values = tokens[group];
    if (!values) continue;
    for (const [key, value] of Object.entries(values)) {
      const variable = TOKEN_VARIABLES[group][key as never];
      if (!variable || value === undefined) continue;
      root.style.setProperty(variable, String(value));
      nextVariables.add(variable);
    }
  }
  for (const variable of appliedVariables) {
    if (!nextVariables.has(variable)) root.style.removeProperty(variable);
  }
  appliedVariables = nextVariables;
}

function contentWidthValue(value: AppearancePreferences["contentWidth"]): string {
  if (typeof value === "number") return `${value}px`;
  if (value === "narrow") return "72ch";
  if (value === "wide") return "min(96vw, 1440px)";
  return "1120px";
}

export function applyTheme(resolved: ResolvedTheme, preferences: AppearancePreferences): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = resolved.mode;
  root.dataset.themeId = resolved.definition.id;
  root.dataset.themeNavigation = resolved.definition.variants.navigation;
  root.dataset.themeHeader = resolved.definition.variants.header;
  root.dataset.themeContent = resolved.definition.variants.content;
  root.dataset.themeCards = resolved.definition.variants.cards;
  root.dataset.themeComposer = resolved.definition.variants.composer;
  root.dataset.themeNavigationSide = resolved.definition.layout.navigationSide;
  root.dataset.themeContentAlignment = resolved.definition.layout.contentAlignment;
  root.dataset.themeHeaderVisible = String(resolved.definition.layout.headerVisible);
  root.dataset.themeDensity = preferences.density;
  root.dataset.themeMotion = preferences.motion;
  applyTokens(root, resolved.tokens);
  if (resolved.definition.layout.navigationWidth !== undefined) {
    root.style.setProperty("--mr-size-navigation-width", `${resolved.definition.layout.navigationWidth}px`);
  } else if (resolved.tokens.size?.navigationWidth === undefined) {
    root.style.removeProperty("--mr-size-navigation-width");
  }
  if (resolved.definition.layout.contentMaxWidth !== undefined) {
    root.style.setProperty("--mr-size-content-max-width", `${resolved.definition.layout.contentMaxWidth}px`);
  }
  if (resolved.definition.layout.composerMaxWidth !== undefined) {
    root.style.setProperty("--mr-size-composer-max-width", `${resolved.definition.layout.composerMaxWidth}px`);
  } else if (resolved.tokens.size?.composerMaxWidth === undefined) {
    root.style.removeProperty("--mr-size-composer-max-width");
  }
  root.style.setProperty("--mr-font-ui-scale", String(preferences.uiScale));
  root.style.setProperty("--mr-font-content-scale", String(preferences.contentScale));
  root.style.setProperty("--mr-font-code-scale", String(preferences.codeScale));
  root.style.setProperty("--mr-size-content-max-width", contentWidthValue(preferences.contentWidth));
  if (resolved.definition.customCssEnabled && resolved.definition.customCss.trim()) {
    void import("./customCss")
      .then(({ applyCustomCss }) => applyCustomCss(resolved.definition.customCss, true, resolved.definition.customCssGlobal ?? false))
      .catch((error) => console.error("[theme] Failed to apply custom CSS", error));
  } else {
    document.getElementById("moereview-custom-theme-css")?.remove();
  }
}
