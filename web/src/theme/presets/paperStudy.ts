import type { ThemeDefinition } from "../types";

export const paperStudyTheme: ThemeDefinition = {
  schemaVersion: 1, id: "paper-study", name: "纸上研习", description: "温润纸面与衬线正文，适合长文和笔记。", builtIn: true,
  tokens: {
    light: { color: { page: "#f3f0e8", pageSecondary: "#faf8f2", surface: "#fffdf7", surfaceMuted: "#eee9dc", text: "#29261f", textSecondary: "#625d51", textTertiary: "#8b8475", border: "#d9d1c0", borderStrong: "#bdb29c", accent: "#356859", accentHover: "#285247", accentSoft: "#dce8df", focus: "#356859", selection: "#d6e5dc" }, font: { content: "Georgia, 'Noto Serif SC', 'Songti SC', serif", heading: "Georgia, 'Noto Serif SC', serif", lineHeightContent: 1.88 }, radius: { control: "4px", card: "4px", panel: "6px", overlay: "8px" }, effect: { shadowCard: "0 1px 2px rgba(54, 45, 30, 0.06)", shadowFloating: "0 16px 42px rgba(54, 45, 30, 0.14)" } },
    dark: { color: { page: "#171713", pageSecondary: "#1d1c17", surface: "#24231d", surfaceMuted: "#2b2922", text: "#e8e2d4", textSecondary: "#b9b09e", textTertiary: "#80796b", border: "#39362d", borderStrong: "#554f41", accent: "#83b7a2", accentHover: "#9ac7b4", accentSoft: "#273d34", focus: "#83b7a2", selection: "#304c40" }, font: { content: "Georgia, 'Noto Serif SC', 'Songti SC', serif", heading: "Georgia, 'Noto Serif SC', serif", lineHeightContent: 1.88 }, radius: { control: "4px", card: "4px", panel: "6px", overlay: "8px" }, effect: { shadowCard: "none", shadowFloating: "0 18px 48px rgba(0, 0, 0, 0.38)" } },
  },
  variants: { navigation: "sidebar", header: "minimal", content: "document", cards: "flat", composer: "docked" },
  layout: { navigationSide: "left", navigationWidth: 72, contentAlignment: "center", contentMaxWidth: 780, composerMaxWidth: 780, headerVisible: true },
  customCss: "", customCssEnabled: false, createdAt: "2026-07-11T00:00:00.000Z", updatedAt: "2026-07-11T00:00:00.000Z",
};
