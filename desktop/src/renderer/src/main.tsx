// desktop/src/renderer/src/main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DesktopBootstrap } from "./DesktopBootstrap";
import "@web/index.css";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DesktopBootstrap appLoader={() => import("@web/App")} />
  </StrictMode>
);
