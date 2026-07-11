import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE_PREFERENCES, DEFAULT_THEME_ID } from "../../../theme/constants";
import { useThemeStore } from "../../../theme/themeStore";
import { ThemeSettingsDrawer } from "../ThemeSettingsDrawer";

describe("ThemeSettingsDrawer", () => {
  beforeEach(() => useThemeStore.setState({
    activeThemeId: DEFAULT_THEME_ID,
    preferences: { ...DEFAULT_APPEARANCE_PREFERENCES },
    customThemes: [], history: [], future: [], safeMode: false, resolvedMode: "light",
  }));

  it("opens the laboratory and copies a built-in theme before editing", () => {
    render(<ThemeSettingsDrawer open onClose={() => undefined} />);
    fireEvent.click(screen.getByRole("tab", { name: "实验室" }));
    expect(screen.getByRole("heading", { name: "创建可编辑副本" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "复制并开始编辑" }));
    expect(screen.getByText("正在编辑")).toBeInTheDocument();
    expect(useThemeStore.getState().customThemes).toHaveLength(1);
  });
});
