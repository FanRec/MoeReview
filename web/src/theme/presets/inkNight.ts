import type { ThemeDefinition } from "../types";

export const inkNightTheme: ThemeDefinition = {
  schemaVersion: 1, id: "ink-night", name: "墨夜专注", description: "低眩光、弱边界的沉浸式夜间学习环境。", builtIn: true,
  tokens: {
    light: { color: { page: "#eef1f2", pageSecondary: "#f7f9f9", surface: "#ffffff", surfaceMuted: "#e5e9ea", navigation: "#1c2426", text: "#192326", textSecondary: "#566468", textTertiary: "#879397", border: "#d9dfe0", borderStrong: "#bac5c7", accent: "#007f7a", accentHover: "#006964", accentSoft: "#d5ecea", focus: "#007f7a", selection: "#cae6e3" }, font: { heading: "'Segoe UI', 'PingFang SC', sans-serif", lineHeightContent: 1.72 }, radius: { control: "8px", card: "12px", panel: "16px", overlay: "18px" }, effect: { shadowCard: "none", shadowFloating: "0 20px 58px rgba(10, 28, 31, 0.16)" } },
    dark: { color: { page: "#090d0e", pageSecondary: "#0d1213", surface: "#13191a", surfaceMuted: "#182021", surfaceRaised: "#1d2627", navigation: "#070a0b", text: "#dbe3e2", textSecondary: "#94a3a1", textTertiary: "#5f6d6c", border: "#1e292a", borderStrong: "#304041", accent: "#55c7bd", accentHover: "#76d5cc", accentSoft: "#173532", focus: "#55c7bd", selection: "#20443f", codeBackground: "#070b0c" }, font: { heading: "'Segoe UI', 'PingFang SC', sans-serif", lineHeightContent: 1.72 }, radius: { control: "8px", card: "12px", panel: "16px", overlay: "18px" }, effect: { shadowCard: "none", shadowFloating: "0 22px 64px rgba(0, 0, 0, 0.6)", surfaceOpacity: 0.94 } },
  },
  variants: { navigation: "floating", header: "minimal", content: "document", cards: "filled", composer: "minimal" },
  layout: { navigationSide: "left", navigationWidth: 64, contentAlignment: "center", contentMaxWidth: 860, composerMaxWidth: 720, headerVisible: true },
  customCss: "", customCssEnabled: false, createdAt: "2026-07-11T00:00:00.000Z", updatedAt: "2026-07-11T00:00:00.000Z",
};
