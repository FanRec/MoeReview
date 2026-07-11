import type { ThemeDefinition } from "../types";

const BUILT_IN_TIMESTAMP = "2026-07-11T00:00:00.000Z";

export const nativeMinimalTheme: ThemeDefinition = {
  schemaVersion: 1,
  id: "native-minimal",
  name: "原生简约",
  description: "安静、清晰的现代学习工作台。",
  builtIn: true,
  tokens: { light: {}, dark: {} },
  variants: {
    navigation: "rail",
    header: "standard",
    content: "workspace",
    cards: "outlined",
    composer: "floating",
  },
  layout: {
    navigationSide: "left",
    contentAlignment: "center",
    headerVisible: true,
  },
  customCss: "",
  customCssEnabled: false,
  createdAt: BUILT_IN_TIMESTAMP,
  updatedAt: BUILT_IN_TIMESTAMP,
};
