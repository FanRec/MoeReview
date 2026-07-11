import type { ThemeDefinition } from "../types";

export const terminalTheme: ThemeDefinition = {
  schemaVersion: 1, id: "terminal-workbench", name: "终端工作台", description: "紧凑密度、等宽元素和硬朗描边。", builtIn: true,
  tokens: {
    light: { color: { page: "#edf1ed", pageSecondary: "#f7faf7", surface: "#ffffff", surfaceMuted: "#e3e9e3", navigation: "#162019", navigationText: "#d9f3df", text: "#17201a", textSecondary: "#506057", textTertiary: "#7b8b81", border: "#c9d3cb", borderStrong: "#7f9184", accent: "#167347", accentHover: "#0e5e38", accentSoft: "#d6eadf", focus: "#167347", selection: "#c8e3d4", codeBackground: "#101713", codeText: "#cdebd7" }, font: { ui: "'JetBrains Mono', Consolas, monospace", heading: "'JetBrains Mono', Consolas, monospace", code: "'JetBrains Mono', Consolas, monospace", lineHeightUi: 1.4 }, radius: { control: "2px", card: "2px", panel: "2px", overlay: "4px" }, space: { scale: 0.86 }, effect: { shadowCard: "none", shadowFloating: "6px 6px 0 rgba(22, 32, 25, 0.2)" } },
    dark: { color: { page: "#0b100d", pageSecondary: "#0e1511", surface: "#131d17", surfaceMuted: "#19251e", navigation: "#070b08", navigationText: "#adf0c2", text: "#cfe3d5", textSecondary: "#8fa497", textTertiary: "#5d7164", border: "#22342a", borderStrong: "#42614e", accent: "#4fdb88", accentHover: "#73e6a1", accentSoft: "#173a25", focus: "#4fdb88", selection: "#1d4b30", codeBackground: "#070b08", codeText: "#b9efca" }, font: { ui: "'JetBrains Mono', Consolas, monospace", heading: "'JetBrains Mono', Consolas, monospace", code: "'JetBrains Mono', Consolas, monospace", lineHeightUi: 1.4 }, radius: { control: "2px", card: "2px", panel: "2px", overlay: "4px" }, space: { scale: 0.86 }, effect: { shadowCard: "none", shadowFloating: "6px 6px 0 rgba(0, 0, 0, 0.5)" } },
  },
  variants: { navigation: "rail", header: "minimal", content: "wide", cards: "outlined", composer: "docked" },
  layout: { navigationSide: "left", navigationWidth: 50, contentAlignment: "left", contentMaxWidth: 1360, composerMaxWidth: 1100, headerVisible: true },
  customCss: "", customCssEnabled: false, createdAt: "2026-07-11T00:00:00.000Z", updatedAt: "2026-07-11T00:00:00.000Z",
};
