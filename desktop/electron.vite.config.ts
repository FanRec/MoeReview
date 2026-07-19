import { resolve } from "node:path";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";

const webRoot = resolve(__dirname, "..", "web");
const webSrc = resolve(webRoot, "src");

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, "src/main/index.ts") },
      },
    },
    resolve: {
      alias: {
        "@moereview/hub": resolve(__dirname, "..", "mcp-server", "dist"),
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, "src/preload/index.ts") },
      },
    },
  },
  renderer: {
    root: resolve(__dirname, "src/renderer"),
    // 复用 web/public 下的静态资源(主题预览图、favicon 等),build 时会复制到 out/renderer/
    publicDir: resolve(webRoot, "public"),
    resolve: {
      alias: {
        "@": webSrc,
        "@web": webSrc,
        // katex / highlight.js 只在 web/node_modules 安装,desktop 通过 alias 引用其 CSS
        "katex/dist/katex.min.css": resolve(webRoot, "node_modules", "katex", "dist", "katex.min.css"),
        "highlight.js/styles/github-dark.css": resolve(webRoot, "node_modules", "highlight.js", "styles", "github-dark.css"),
      },
      dedupe: ["react", "react-dom"],
    },
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, "src/renderer/index.html") },
      },
    },
    plugins: [react()],
    optimizeDeps: {
      include: [
        "react",
        "react-dom/client",
        "sonner",
        "zustand",
        "react-markdown",
        "remark-gfm",
        "remark-math",
        "rehype-highlight",
        "rehype-katex",
        "rehype-raw",
        "rehype-sanitize",
        "katex",
        "highlight.js",
        "mermaid",
        "lucide-react",
        "culori",
        "fflate",
        "jsonc-parser",
        "zod",
        "unist-util-visit",
        "remark-directive",
        "@uiw/react-codemirror",
      ],
    },
  },
});
