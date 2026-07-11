import { describe, expect, it } from "vitest";
import { builtInThemes } from "../presets";
import { migrateThemeState } from "../schema/migrations";
import { themeDefinitionSchema } from "../schema/themeSchema";
import { validateThemeToken } from "../schema/tokenSchema";
import { DEFAULT_THEME_STATE } from "../constants";

describe("theme schema", () => {
  it("accepts every built-in theme", () => {
    expect(builtInThemes).toHaveLength(6);
    for (const theme of builtInThemes) expect(themeDefinitionSchema.safeParse(theme).success).toBe(true);
  });

  it("rejects invalid colors and numeric boundaries", () => {
    expect(validateThemeToken("color", "page", "not-a-color").success).toBe(false);
    expect(validateThemeToken("color", "page", "rgba(1, 2, 3, .5)").success).toBe(true);
    expect(validateThemeToken("effect", "surfaceOpacity", 1.1).success).toBe(false);
    expect(validateThemeToken("font", "lineHeightContent", 0).success).toBe(false);
  });

  it("migrates missing history and rejects unsupported versions", () => {
    const legacyShape = { ...DEFAULT_THEME_STATE } as Record<string, unknown>;
    delete legacyShape.history;
    expect(migrateThemeState(legacyShape).history).toEqual([]);
    expect(() => migrateThemeState({ ...DEFAULT_THEME_STATE, schemaVersion: 2 })).toThrow(/invalid theme state/i);
  });
});
