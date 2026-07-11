import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE_PREFERENCES, DEFAULT_THEME_ID } from "../constants";
import { useThemeStore } from "../themeStore";

describe("theme store", () => {
  beforeEach(() => {
    localStorage.clear();
    useThemeStore.setState({
      activeThemeId: DEFAULT_THEME_ID,
      preferences: { ...DEFAULT_APPEARANCE_PREFERENCES, mode: "light" },
      customThemes: [],
      history: [],
      future: [],
      safeMode: false,
      resolvedMode: "light",
    });
  });

  it("creates a protected editable copy of a built-in theme", () => {
    useThemeStore.getState().createEditableCopy();
    const state = useThemeStore.getState();
    expect(state.customThemes).toHaveLength(1);
    expect(state.activeThemeId).toBe(state.customThemes[0].id);
    expect(state.customThemes[0].extends).toBe(DEFAULT_THEME_ID);
    expect(state.customThemes[0].builtIn).toBe(false);
  });

  it("leaves safe mode when the user explicitly selects a theme", () => {
    useThemeStore.setState({ safeMode: true });
    localStorage.setItem("moereview-theme-safe-mode", "1");
    useThemeStore.getState().setActiveTheme("swiss-grid");
    expect(useThemeStore.getState().activeThemeId).toBe("swiss-grid");
    expect(useThemeStore.getState().safeMode).toBe(false);
    expect(localStorage.getItem("moereview-theme-safe-mode")).toBe("0");
  });

  it("records changes and supports undo and redo", () => {
    useThemeStore.getState().createEditableCopy();
    useThemeStore.getState().updateToken("color", "page", "#112233");
    expect(useThemeStore.getState().history).toHaveLength(1);
    useThemeStore.getState().updateToken("color", "page", "#334455");
    useThemeStore.getState().undoTheme();
    const undoTheme = useThemeStore.getState().customThemes[0];
    expect(undoTheme.tokens.light.color?.page).toBe("#112233");
    useThemeStore.getState().redoTheme();
    expect(useThemeStore.getState().customThemes[0].tokens.light.color?.page).toBe("#334455");
  });

  it("caps history at twenty snapshots", () => {
    useThemeStore.getState().createEditableCopy();
    for (let index = 0; index < 25; index += 1) {
      useThemeStore.getState().updateToken("font", "lineHeightContent", 1 + index / 100);
    }
    expect(useThemeStore.getState().history).toHaveLength(20);
  });
});
