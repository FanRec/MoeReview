import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import "katex/dist/katex.min.css";
import "highlight.js/styles/github-dark.css";
import "./styles/theme/tokens.css";
import "./index.css";
import "./design-system.css";
import "./styles/theme/settings.css";
import "./styles/theme/variants.css";
import App from "./App.tsx";
import { initializeThemeRuntime } from "./theme/themeStore";

initializeThemeRuntime();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <Toaster position="top-center" richColors />
  </StrictMode>,
);
