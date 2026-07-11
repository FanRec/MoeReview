import type { ThemeDefinition } from "../types";

export const swissGridTheme: ThemeDefinition = {
  schemaVersion: 1, id: "swiss-grid", name: "瑞士网格", description: "高对比、无阴影与明确色块关系。", builtIn: true,
  tokens: {
    light: { color: { page: "#f2f2ef", pageSecondary: "#ffffff", surface: "#ffffff", surfaceMuted: "#e7e7e2", navigation: "#e63224", navigationText: "#ffffff", text: "#111111", textSecondary: "#4e4e49", textTertiary: "#777771", border: "#c7c7c0", borderStrong: "#111111", accent: "#e63224", accentHover: "#bd261c", accentSoft: "#f5d8d4", focus: "#111111", selection: "#f0c6c1" }, font: { ui: "Helvetica, Arial, 'Noto Sans SC', sans-serif", content: "Helvetica, Arial, 'Noto Sans SC', sans-serif", heading: "Helvetica, Arial, 'Noto Sans SC', sans-serif", weightStrong: 800, lineHeightContent: 1.62 }, radius: { control: "0px", card: "0px", panel: "0px", overlay: "0px" }, effect: { shadowCard: "none", shadowFloating: "none", shadowOverlay: "none" }, motion: { durationFast: "0.08s", durationNormal: "0.12s", durationSlow: "0.18s" } },
    dark: { color: { page: "#111111", pageSecondary: "#171717", surface: "#1e1e1e", surfaceMuted: "#282828", navigation: "#ff4b3e", navigationText: "#111111", text: "#f5f5ef", textSecondary: "#b8b8b0", textTertiary: "#7b7b74", border: "#353535", borderStrong: "#f5f5ef", accent: "#ff5a4d", accentHover: "#ff7a70", accentSoft: "#4a2220", focus: "#f5f5ef", selection: "#5b2926" }, font: { ui: "Helvetica, Arial, 'Noto Sans SC', sans-serif", content: "Helvetica, Arial, 'Noto Sans SC', sans-serif", heading: "Helvetica, Arial, 'Noto Sans SC', sans-serif", weightStrong: 800, lineHeightContent: 1.62 }, radius: { control: "0px", card: "0px", panel: "0px", overlay: "0px" }, effect: { shadowCard: "none", shadowFloating: "none", shadowOverlay: "none" }, motion: { durationFast: "0.08s", durationNormal: "0.12s", durationSlow: "0.18s" } },
  },
  variants: { navigation: "rail", header: "standard", content: "wide", cards: "flat", composer: "minimal" },
  layout: { navigationSide: "left", navigationWidth: 58, contentAlignment: "left", contentMaxWidth: 1280, composerMaxWidth: 1000, headerVisible: true },
  customCss: "", customCssEnabled: false, createdAt: "2026-07-11T00:00:00.000Z", updatedAt: "2026-07-11T00:00:00.000Z",
};
