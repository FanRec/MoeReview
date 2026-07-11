import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE_PREFERENCES } from "../constants";
import { deriveAccentTokens } from "../runtime/deriveAccent";
import { resolveTheme } from "../runtime/resolveTheme";
import { nativeMinimalTheme } from "../presets/nativeMinimal";
import type { ThemeDefinition } from "../types";

describe("theme resolution", () => {
  it("applies child token overrides after the built-in parent", () => {
    const custom: ThemeDefinition = {
      ...nativeMinimalTheme,
      id: "resolution-test",
      name: "Resolution test",
      builtIn: false,
      extends: nativeMinimalTheme.id,
      tokens: { light: { color: { page: "#123456" } }, dark: {} },
    };
    const resolved = resolveTheme(custom.id, { ...DEFAULT_APPEARANCE_PREFERENCES, mode: "light" }, [custom]);
    expect(resolved.tokens.color?.page).toBe("#123456");
    expect(resolved.tokens.color?.text).toBe(nativeMinimalTheme.tokens.light.color?.text);
  });

  it("derives usable accent companion tokens", () => {
    const tokens = deriveAccentTokens("#c5443c", "light", "#ffffff");
    expect(tokens.color?.accent).toBeTruthy();
    expect(tokens.color?.accentHover).not.toBe(tokens.color?.accent);
    expect(tokens.color?.accentSoft).toMatch(/rgb|#/i);
  });

  it("falls back when inheritance is cyclic", () => {
    const cyclic = { ...nativeMinimalTheme, id: "cyclic", builtIn: false, extends: "cyclic" };
    const resolved = resolveTheme("cyclic", { ...DEFAULT_APPEARANCE_PREFERENCES, mode: "dark" }, [cyclic]);
    expect(resolved.definition.id).toBe(nativeMinimalTheme.id);
  });
});
