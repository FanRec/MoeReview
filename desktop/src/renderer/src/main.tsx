// desktop/src/renderer/src/main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DesktopBootstrap } from "./DesktopBootstrap";
import { initializeThemeRuntime } from "@web/theme/themeStore";
// 与 web/src/main.tsx 保持一致:引入全部样式(tokens → index → design-system → settings → variants)
import "katex/dist/katex.min.css";
import "highlight.js/styles/github-dark.css";
import "@web/styles/theme/tokens.css";
import "@web/index.css";
import "@web/design-system.css";
import "@web/styles/theme/settings.css";
import "@web/styles/theme/variants.css";
import "./styles.css";

// 应用用户保存的主题偏好(如 dark mode、自定义主题)
initializeThemeRuntime();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DesktopBootstrap appLoader={() => import("@web/App")} />
  </StrictMode>
);
