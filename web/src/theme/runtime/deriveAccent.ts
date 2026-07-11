import { formatHex, interpolate, parse, wcagContrast } from "./color";
import type { ResolvedThemeMode } from "../types";
import type { ThemeTokenOverrides } from "../schema/tokenSchema";

const MINIMUM_TEXT_CONTRAST = 4.5;

function mix(first: string, second: string, amount: number): string {
  const value = interpolate([first, second], "oklch")(amount);
  return formatHex(value) ?? first;
}

export function deriveAccentTokens(
  accent: string,
  mode: ResolvedThemeMode,
  surface: string,
): ThemeTokenOverrides {
  const parsedAccent = parse(accent);
  const parsedSurface = parse(surface);
  if (!parsedAccent || !parsedSurface) {
    throw new Error(`Invalid accent or surface color: ${accent}, ${surface}`);
  }

  const hoverTarget = mode === "dark" ? "#ffffff" : "#000000";
  const softTarget = mode === "dark" ? "#121417" : "#ffffff";
  const contrast = wcagContrast(parsedAccent, parsedSurface);
  const focus = contrast >= MINIMUM_TEXT_CONTRAST
    ? accent
    : mix(accent, hoverTarget, mode === "dark" ? 0.22 : 0.28);

  return {
    color: {
      accent,
      accentHover: mix(accent, hoverTarget, mode === "dark" ? 0.16 : 0.12),
      accentSoft: mix(accent, softTarget, 0.86),
      accentSofter: mix(accent, softTarget, 0.93),
      focus,
      selection: mix(accent, softTarget, 0.82),
    },
  };
}

export function hasAccessibleContrast(foreground: string, background: string): boolean {
  const parsedForeground = parse(foreground);
  const parsedBackground = parse(background);
  if (!parsedForeground || !parsedBackground) return false;
  return wcagContrast(parsedForeground, parsedBackground) >= MINIMUM_TEXT_CONTRAST;
}
