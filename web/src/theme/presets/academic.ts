import type { ThemeDefinition } from "../types";

export const academicTheme: ThemeDefinition = {
  schemaVersion: 1, id: "academic-publishing", name: "学术出版", description: "严格网格、强标题层级和宽阔留白。", builtIn: true,
  tokens: {
    light: { color: { page: "#f8f8f7", pageSecondary: "#ffffff", surface: "#ffffff", surfaceMuted: "#eeeeec", navigation: "#f8f8f7", navigationText: "#181816", text: "#181816", textSecondary: "#52524d", textTertiary: "#81817a", border: "#d2d2cc", borderStrong: "#8e8e86", accent: "#9b2730", accentHover: "#7f1e26", accentSoft: "#f1dfe0", focus: "#9b2730", selection: "#ecd5d7" }, font: { content: "Charter, Georgia, 'Noto Serif SC', serif", heading: "'Arial Narrow', 'Noto Sans SC', sans-serif", lineHeightContent: 1.82, weightStrong: 750 }, radius: { control: "0px", card: "0px", panel: "0px", overlay: "2px" }, effect: { shadowCard: "none", shadowFloating: "0 12px 32px rgba(20, 20, 18, 0.12)" } },
    dark: { color: { page: "#151514", pageSecondary: "#1a1a18", surface: "#20201e", surfaceMuted: "#282825", navigation: "#151514", navigationText: "#f0f0ea", text: "#eeeeE8", textSecondary: "#b4b4ab", textTertiary: "#77776f", border: "#353531", borderStrong: "#66665e", accent: "#e1787f", accentHover: "#ed969b", accentSoft: "#48272a", focus: "#e1787f", selection: "#553034" }, font: { content: "Charter, Georgia, 'Noto Serif SC', serif", heading: "'Arial Narrow', 'Noto Sans SC', sans-serif", lineHeightContent: 1.82, weightStrong: 750 }, radius: { control: "0px", card: "0px", panel: "0px", overlay: "2px" }, effect: { shadowCard: "none", shadowFloating: "0 14px 38px rgba(0, 0, 0, 0.44)" } },
  },
  variants: { navigation: "sidebar", header: "standard", content: "document", cards: "outlined", composer: "docked" },
  layout: { navigationSide: "left", navigationWidth: 62, contentAlignment: "left", contentMaxWidth: 980, composerMaxWidth: 900, headerVisible: true },
  customCss: "", customCssEnabled: false, createdAt: "2026-07-11T00:00:00.000Z", updatedAt: "2026-07-11T00:00:00.000Z",
};
