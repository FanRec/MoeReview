# MoeReview 桌面化降门槛（MVP 档）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 MoeReview 从"需要 Node.js + 手动 build + 手动配 MCP"的极客工具，改造为"双击安装 → 向导一键配 Claude → 即用"的桌面应用，上手门槛从 9 降到 3。

**Architecture:** 用 electron-vite 脚手架新建 `desktop/` 工程，主进程 `import` 现有 Hub 并参数化启动（动态端口），渲染进程复用现有 `web/` React 工程，打包用 electron-builder 生成 NSIS 安装包。MCP 配置向导通过 IPC 在主进程安全读写 Claude Desktop 的 `claude_desktop_config.json`，动态端口通过 `MOEREVIEW_HUB_URL` 环境变量传递给 adapter（现有代码已支持此环境变量）。

**Tech Stack:** Electron 33+、electron-vite、electron-builder、vitest（沿用现有）、React 19（沿用现有 web/）

---

## 当前状态分析

### 现有代码关键事实（已核实）

1. **`mcp-server/src/hub.ts`**：只有 3 行，调用 `initSessions()` → `initStorage()` → `startHttpWsServer()`，无参数，无导出。
2. **`mcp-server/src/ws/server.ts:804`**：`startHttpWsServer()` 无参数。PORT 在 `server.ts:56` 是模块级常量 `const PORT = Number(process.env.MOEREVIEW_HUB_PORT ?? 3456)`。WEB_DIST 在 `server.ts:60` 是 `join(__dirname, "..", "..", "..", "web", "dist")`。
3. **`mcp-server/src/hub/client.ts:1`**：`const HUB_URL = process.env.MOEREVIEW_HUB_URL ?? "http://localhost:3456"`——adapter 已经支持环境变量配置 Hub URL。
4. **`web/src/hooks/useExamForge.ts:6-7`**：硬编码 `const HUB_ORIGIN = "http://localhost:3456"` 和 `const WS_URL = "ws://localhost:3456/ws"`。
5. **`web/src/components/SessionList.tsx:12`**：硬编码 `const HUB_ORIGIN = "http://localhost:3456"`。
6. **`mcp-server/package.json`**：无 `@iarna/toml` 依赖；有 `"type": "module"`。
7. **`web/package.json`**：React 19.2、Vite 8、Vitest 4.1。
8. **Claude Desktop 配置路径**（已核实）：Windows `%APPDATA%\Claude\claude_desktop_config.json`，macOS `~/Library/Application Support/Claude/claude_desktop_config.json`，格式 JSON，字段 `mcpServers`。

### MVP 档范围（用户确认）

- 阶段 1：Electron 化（双击安装即可开窗使用，门槛 9→5）
- 阶段 2：Claude 向导（一键配置 MCP，门槛 5→3）
- 不含：Cursor/Codex/Trae 向导、打包 node 二进制、开机自启、命名统一

### 设计原则（用户偏好）

- 恰到好处，避免过度工程
- 现有成熟方案优先，不重复造轮子
- 复习效率和用户体验优先
- 计划为后续完整档铺路，MVP 要扎实

---

## 文件结构

### 新增文件

| 文件 | 职责 |
|---|---|
| `desktop/package.json` | desktop 工程依赖与脚本 |
| `desktop/electron.vite.config.ts` | electron-vite 构建配置（main/preload/renderer 三段） |
| `desktop/electron-builder.yml` | electron-builder 打包配置 |
| `desktop/tsconfig.json` | desktop 工程 TS 配置 |
| `desktop/src/main/index.ts` | Electron 主进程入口，启动 Hub + 开窗 |
| `desktop/src/main/hub-bridge.ts` | Hub 生命周期管理（启动/关闭/端口） |
| `desktop/src/main/paths.ts` | 资源路径解析（开发/打包分支） |
| `desktop/src/main/single-instance.ts` | 单实例锁 |
| `desktop/src/main/ipc/config.ts` | MCP 配置 IPC handler（检测/读取/写入） |
| `desktop/src/main/mcp/claude.ts` | Claude Desktop 配置检测与写入逻辑 |
| `desktop/src/main/mcp/detector.ts` | Agent 客户端检测（文件存在检测） |
| `desktop/src/main/mcp/types.ts` | MCP 配置相关 TS 类型 |
| `desktop/src/preload/index.ts` | preload 脚本，contextBridge 暴露 API |
| `desktop/src/preload/index.d.ts` | 渲染进程全局类型声明 |
| `desktop/src/renderer/index.html` | 渲染进程入口 HTML |
| `desktop/src/renderer/src/main.tsx` | 渲染进程 React 入口（薄封装，复用 web/src） |
| `desktop/src/renderer/src/DesktopBootstrap.tsx` | 桌面端引导组件（首启动检测 + 向导入口） |
| `desktop/src/renderer/src/SetupWizard.tsx` | MCP 配置向导 UI |
| `desktop/src/renderer/src/styles.css` | 桌面端专属样式（向导等） |
| `desktop/src/main/__tests__/paths.test.ts` | 路径解析测试 |
| `desktop/src/main/__tests__/mcp-detector.test.ts` | Agent 检测测试 |
| `desktop/src/main/__tests__/claude-writer.test.ts` | Claude 配置写入测试 |
| `desktop/src/main/__tests__/hub-bridge.test.ts` | Hub 生命周期测试 |
| `desktop/src/preload/__tests__/api.test.ts` | preload API 契约测试 |
| `desktop/build/icon.ico` | Windows 应用图标（占位，后续替换） |
| `desktop/.gitignore` | desktop 工程忽略规则 |

### 修改现有文件

| 文件 | 改动 | 为什么 |
|---|---|---|
| `mcp-server/src/ws/server.ts` | `startHttpWsServer` 接受 `{ port?, staticDir? }` 参数，返回 `{ server, close }` | Electron 主进程需动态端口 + 自定义静态目录 |
| `mcp-server/src/hub.ts` | 导出 `startHub(opts)` 函数，保留命令行入口 | Electron import 复用，命令行用法不变 |
| `web/src/hooks/useExamForge.ts` | HUB_ORIGIN/WS_URL 改为从 `window.__MOEREVIEW_HUB__` 或 import.meta.env 读取 | Electron 动态端口，硬编码会失效 |
| `web/src/components/SessionList.tsx` | 同上，HUB_ORIGIN 动态化 | 同上 |
| `web/src/utils/hub-url.ts` | 新建，集中管理 Hub URL 解析 | DRY，单一职责 |
| `.gitignore` | 添加 `desktop/node_modules`、`desktop/out`、`desktop/release` | 忽略构建产物 |

---

## 假设与决策

### 决策

1. **脚手架选 electron-vite**：现有 web/ Vite 配置可迁移到 renderer 段；主进程热重载加速迭代；官方脚手架默认配 electron-builder。
2. **打包选 electron-builder**：`extraResources` 直拷 `mcp-server/dist`；NSIS 支持安装目录选择；`process.resourcesPath` 行为明确。
3. **Hub 端口用 0（OS 分配）**：避免端口冲突，动态端口通过环境变量传给 adapter。MVP 档为简化，仍用固定端口 3456（向后兼容），动态端口留到完整档。
4. **MCP 配置只支持 Claude（JSON）**：MVP 档不引入 TOML 依赖，降低复杂度。Cursor/Codex/Trae 留到完整档。
5. **检测策略用文件存在检测**：检测配置文件路径是否存在，简单可靠，跨平台一致。
6. **renderer 复用 web/src**：不复制 web 源码，而是通过 vite alias 让 desktop renderer 引用 `web/src`，DRY。
7. **adapter 路径定位**：打包后 `process.resourcesPath/mcp-server/dist/index.js`，开发态 `mcp-server/dist/index.js`。
8. **Hub URL 传递给前端**：主进程启动 Hub 后，通过 preload 的 `contextBridge` 暴露 `getHubUrl()`，渲染进程读 `window.moereviewDesktop.getHubUrl()`。

### 假设

1. 用户机器已装 Node.js 20.19+（能跑 MCP adapter）。完整档再处理"打包 node 二进制"。
2. 用户已装 Claude Desktop（向导会检测，未装则提示下载链接）。
3. Windows 为主平台，macOS 后续支持（代码预留跨平台分支）。
4. 现有 web/ 和 mcp-server/ 测试通过（`npm test --prefix web` 和 mcp-server 现有测试）。

---

## Task 1: Hub 入口参数化（现有代码最小改动）

**Files:**
- Modify: `mcp-server/src/ws/server.ts`（`startHttpWsServer` 签名与返回值）
- Modify: `mcp-server/src/hub.ts`（导出 `startHub` 函数）
- Test: `mcp-server/src/__tests__/hub-entry.test.ts`

**为什么先做这步**：这是整个方案的"第一块多米诺骨牌"。Electron 主进程要 import Hub，必须让 Hub 可接受参数且返回可关闭的句柄。这步跑通后，后面所有工作风险大降。向后兼容：命令行 `npm run hub` 用法不变。

- [ ] **Step 1: 写失败测试——startHub 接受端口参数**

```typescript
// mcp-server/src/__tests__/hub-entry.test.ts
import { describe, it, expect, afterEach } from "vitest";
import { startHub } from "../hub.js";
import type { Server } from "node:http";

describe("startHub", () => {
  let handle: { server: Server; close: () => Promise<void> } | null = null;

  afterEach(async () => {
    if (handle) {
      await handle.close();
      handle = null;
    }
  });

  it("accepts port option and returns server with close", async () => {
    handle = await startHub({ port: 0 }); // 0 = OS 分配临时端口
    expect(handle).toBeDefined();
    expect(handle!.server).toBeDefined();
    expect(typeof handle!.close).toBe("function");
    const address = handle!.server.address();
    expect(typeof address).toBe("object");
    expect(address!.port).toBeGreaterThan(0);
  });

  it("accepts staticDir option", async () => {
    const tmpDir = await import("node:os").then((os) => os.tmpdir());
    handle = await startHub({ port: 0, staticDir: tmpDir });
    expect(handle!.server).toBeDefined();
  });

  it("close stops the server", async () => {
    handle = await startHub({ port: 0 });
    await handle!.close();
    expect(() => handle!.server.address()).toThrow();
    handle = null;
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `cd mcp-server && npx vitest run src/__tests__/hub-entry.test.ts`
Expected: FAIL，`startHub is not a function` 或导入失败。

- [ ] **Step 3: 改造 startHttpWsServer 接受参数并返回句柄**

修改 `mcp-server/src/ws/server.ts`：

```typescript
// 找到第 56 行附近的模块级常量，保留 PORT 作为默认值
const DEFAULT_PORT = Number(process.env.MOEREVIEW_HUB_PORT ?? 3456);

// 修改 startHttpWsServer 签名（第 804 行）
export interface HubOptions {
  port?: number;
  staticDir?: string;
  host?: string;
}

export interface HubHandle {
  server: http.Server;
  close: () => Promise<void>;
}

export async function startHttpWsServer(opts: HubOptions = {}): Promise<HubHandle> {
  await initSessions();

  const port = opts.port ?? DEFAULT_PORT;
  const host = opts.host ?? "127.0.0.1";
  const staticDir = opts.staticDir ?? WEB_DIST;

  const httpServer = http.createServer((req, res) => {
    const path = decodeURIComponent((req.url || "/").split("?")[0]);
    void handleApi(req, res, path)
      .then((handled) => {
        if (!handled) serveStatic(req, res, path, staticDir);
      })
      .catch((error) => {
        json(res, 500, { error: error instanceof Error ? error.message : "failed" });
      });
  });

  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  wss.on("connection", (ws) => {
    // ... 现有连接逻辑保持不变
  });

  // ... 现有 httpServer.listen 逻辑改为：
  await new Promise<void>((resolve, reject) => {
    httpServer.on("error", reject);
    httpServer.listen(port, host, resolve);
  });

  const close = async (): Promise<void> => {
    await new Promise<void>((resolve, reject) => {
      wss.close((err) => (err ? reject(err) : resolve()));
    });
    await new Promise<void>((resolve, reject) => {
      httpServer.close((err) => (err ? reject(err) : resolve()));
    });
  };

  return { server: httpServer, close };
}
```

注意：`serveStatic` 函数也需要接受 `staticDir` 参数（原来读模块级 `WEB_DIST`）。找到 `serveStatic` 定义处，把 `WEB_DIST` 改为参数。

- [ ] **Step 4: 改造 hub.ts 导出 startHub**

修改 `mcp-server/src/hub.ts`：

```typescript
import { initStorage } from "./state/persistence.js";
import { initSessions } from "./state/sessions.js";
import { startHttpWsServer, type HubHandle, type HubOptions } from "./ws/server.js";

export type { HubHandle, HubOptions };

export async function startHub(opts: HubOptions = {}): Promise<HubHandle> {
  await initSessions();
  await initStorage();
  return startHttpWsServer(opts);
}

// 保留命令行入口（直接运行 dist/hub.js 时触发）
async function main(): Promise<void> {
  const handle = await startHub();
  const address = handle.server.address();
  if (typeof address === "object" && address) {
    console.error(`[moereview] Hub listening on http://127.0.0.1:${address.port}`);
  }
  // 优雅关闭
  const shutdown = async () => {
    await handle.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// 仅在直接执行时运行 main（不作为模块导入）
const isMainEntry = import.meta.url === `file://${process.argv[1]}`;
if (isMainEntry) {
  main().catch((error) => {
    console.error("[moereview] Hub fatal:", error);
    process.exit(1);
  });
}
```

- [ ] **Step 5: 运行测试，确认通过**

Run: `cd mcp-server && npx vitest run src/__tests__/hub-entry.test.ts`
Expected: PASS，3 个测试全绿。

- [ ] **Step 6: 验证命令行入口向后兼容**

Run: `cd mcp-server && npm run build && npm run hub`
Expected: Hub 正常启动，输出 `[moereview] Hub listening on http://127.0.0.1:3456`，Ctrl+C 正常退出。

- [ ] **Step 7: 运行现有 mcp-server 测试，确认无回归**

Run: `cd mcp-server && npx vitest run`
Expected: 所有现有测试通过（包括 `bindings.test.ts`）。

- [ ] **Step 8: Commit**

```bash
cd E:\WebProject\LearnBuddy\MoeReview
git add mcp-server/src/ws/server.ts mcp-server/src/hub.ts mcp-server/src/__tests__/hub-entry.test.ts
git commit -m "feat(hub): 参数化 startHttpWsServer 并导出 startHub，支持 Electron 集成"
```

---

## Task 2: 前端 Hub URL 动态化

**Files:**
- Create: `web/src/utils/hub-url.ts`
- Modify: `web/src/hooks/useExamForge.ts:6-7`
- Modify: `web/src/components/SessionList.tsx:12`
- Test: `web/src/utils/__tests__/hub-url.test.ts`

**为什么**：Electron 动态端口下，前端硬编码 `localhost:3456` 会失效。需要统一解析逻辑：Electron 环境读 `window.__MOEREVIEW_HUB_URL__`（由 preload 注入），浏览器环境回退到 `localhost:3456`。

- [ ] **Step 1: 写失败测试——hub-url 解析逻辑**

```typescript
// web/src/utils/__tests__/hub-url.test.ts
import { describe, it, expect, beforeEach } from "vitest";
import { getHubOrigin, getWsUrl } from "../hub-url";

describe("hub-url", () => {
  beforeEach(() => {
    (window as any).__MOEREVIEW_HUB_URL__ = undefined;
  });

  it("returns localhost:3456 when no desktop env injected", () => {
    expect(getHubOrigin()).toBe("http://localhost:3456");
    expect(getWsUrl()).toBe("ws://localhost:3456/ws");
  });

  it("returns injected URL when desktop env present", () => {
    (window as any).__MOEREVIEW_HUB_URL__ = "http://127.0.0.1:54321";
    expect(getHubOrigin()).toBe("http://127.0.0.1:54321");
    expect(getWsUrl()).toBe("ws://127.0.0.1:54321/ws");
  });

  it("converts http to ws protocol", () => {
    (window as any).__MOEREVIEW_HUB_URL__ = "http://127.0.0.1:54321";
    expect(getWsUrl().startsWith("ws://")).toBe(true);
  });

  it("handles https to wss conversion", () => {
    (window as any).__MOEREVIEW_HUB_URL__ = "https://example.com:8443";
    expect(getWsUrl()).toBe("wss://example.com:8443/ws");
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `cd web && npx vitest run src/utils/__tests__/hub-url.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 hub-url.ts**

```typescript
// web/src/utils/hub-url.ts
const FALLBACK_ORIGIN = "http://localhost:3456";

function readInjectedOrigin(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const injected = (window as any).__MOEREVIEW_HUB_URL__ as string | undefined;
  return injected && injected.length > 0 ? injected : undefined;
}

export function getHubOrigin(): string {
  return readInjectedOrigin() ?? FALLBACK_ORIGIN;
}

export function getWsUrl(): string {
  const origin = getHubOrigin();
  const wsOrigin = origin.replace(/^http/, "ws");
  return `${wsOrigin}/ws`;
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `cd web && npx vitest run src/utils/__tests__/hub-url.test.ts`
Expected: PASS，4 个测试全绿。

- [ ] **Step 5: 替换 useExamForge.ts 中的硬编码**

修改 `web/src/hooks/useExamForge.ts`，删除第 6-7 行的硬编码，改为：

```typescript
import { getHubOrigin, getWsUrl } from "../utils/hub-url";
```

所有用到 `HUB_ORIGIN` 的地方改为 `getHubOrigin()`，所有用到 `WS_URL` 的地方改为 `getWsUrl()`。注意确保调用时才求值（不是模块加载时），否则 preload 还没注入就求值了。最稳妥的做法是包成函数调用，如 `new WebSocket(getWsUrl())`。

- [ ] **Step 6: 替换 SessionList.tsx 中的硬编码**

修改 `web/src/components/SessionList.tsx`，删除第 12 行 `const HUB_ORIGIN = "http://localhost:3456";`，改为：

```typescript
import { getHubOrigin } from "../utils/hub-url";
```

所有用到 `HUB_ORIGIN` 的地方改为 `getHubOrigin()`。

- [ ] **Step 7: 运行现有 web 测试，确认无回归**

Run: `cd web && npx vitest run`
Expected: 所有现有测试通过。

- [ ] **Step 8: 运行 lint**

Run: `cd web && npm run lint`
Expected: 无错误。

- [ ] **Step 9: Commit**

```bash
git add web/src/utils/hub-url.ts web/src/utils/__tests__/hub-url.test.ts web/src/hooks/useExamForge.ts web/src/components/SessionList.tsx
git commit -m "refactor(web): Hub URL 动态化，支持 Electron 动态端口"
```

---

## Task 3: desktop 工程初始化（electron-vite 脚手架）

**Files:**
- Create: `desktop/package.json`
- Create: `desktop/electron.vite.config.ts`
- Create: `desktop/tsconfig.json`
- Create: `desktop/.gitignore`
- Create: `desktop/src/main/index.ts`（占位最小入口）
- Create: `desktop/src/preload/index.ts`（占位）
- Create: `desktop/src/renderer/index.html`
- Create: `desktop/src/renderer/src/main.tsx`（引用 web/src）

**为什么**：electron-vite 脚手架提供 main/preload/renderer 三段构建，主进程热重载，渲染进程复用 web/src。这步是 Electron 化的骨架。

- [ ] **Step 1: 创建 desktop/package.json**

```json
{
  "name": "moereview-desktop",
  "version": "0.1.0",
  "private": true,
  "description": "MoeReview 桌面端 - 双击即用学习工作台",
  "author": "MoeReview",
  "main": "./out/main/index.js",
  "type": "module",
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build",
    "preview": "electron-vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "package": "electron-vite build && electron-builder --win",
    "package:dir": "electron-vite build && electron-builder --win --dir"
  },
  "dependencies": {},
  "devDependencies": {
    "@types/node": "^22.10.0",
    "@vitejs/plugin-react": "^6.0.3",
    "electron": "^33.0.0",
    "electron-builder": "^25.1.8",
    "electron-vite": "^2.3.0",
    "typescript": "~5.7.2",
    "vitest": "^4.1.10",
    "vite": "^8.1.1"
  }
}
```

- [ ] **Step 2: 创建 desktop/electron.vite.config.ts**

```typescript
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
    resolve: {
      alias: {
        "@": webSrc,
        "@web": webSrc,
      },
    },
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, "src/renderer/index.html") },
      },
    },
    plugins: [react()],
  },
});
```

- [ ] **Step 3: 创建 desktop/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "allowSyntheticDefaultImports": true,
    "jsx": "react-jsx",
    "types": ["node", "electron-vite/node"],
    "paths": {
      "@/*": ["../web/src/*"],
      "@web/*": ["../web/src/*"]
    },
    "baseUrl": "."
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "out", "release"]
}
```

- [ ] **Step 4: 创建 desktop/.gitignore**

```
node_modules/
out/
release/
*.log
.DS_Store
```

- [ ] **Step 5: 创建占位 main/index.ts（最小可运行）**

```typescript
// desktop/src/main/index.ts
import { app, BrowserWindow } from "electron";
import { join } from "node:path";

let mainWindow: BrowserWindow | null = null;

app.whenReady().then(() => {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
    },
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
```

- [ ] **Step 6: 创建占位 preload/index.ts**

```typescript
// desktop/src/preload/index.ts
export {};
```

- [ ] **Step 7: 创建 renderer/index.html**

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MoeReview</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 8: 创建 renderer/src/main.tsx（复用 web/src/App）**

```typescript
// desktop/src/renderer/src/main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "@web/App";
import "@web/index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 9: 安装依赖并验证 dev 启动**

Run:
```bash
cd E:\WebProject\LearnBuddy\MoeReview\desktop
npm install
```
Expected: 依赖安装成功，无致命错误。

- [ ] **Step 10: 运行 dev，验证窗口能打开**

Run: `cd desktop && npm run dev`
Expected: Electron 窗口打开，显示 web/ 的 App 界面（此时 Hub 还没接，会显示连接失败，正常）。

- [ ] **Step 11: 更新根 .gitignore**

在根 `.gitignore` 末尾追加：

```
desktop/node_modules/
desktop/out/
desktop/release/
```

- [ ] **Step 12: Commit**

```bash
git add desktop/ .gitignore
git commit -m "feat(desktop): 初始化 electron-vite 工程，复用 web/src"
```

---

## Task 4: 主进程集成 Hub（内嵌启动 + 生命周期管理）

**Files:**
- Modify: `desktop/src/main/index.ts`
- Create: `desktop/src/main/hub-bridge.ts`
- Create: `desktop/src/main/paths.ts`
- Create: `desktop/src/main/single-instance.ts`
- Test: `desktop/src/main/__tests__/hub-bridge.test.ts`
- Test: `desktop/src/main/__tests__/paths.test.ts`

**为什么**：这是 Electron 化的核心——主进程内嵌启动 Hub，动态端口，开窗加载 UI。

- [ ] **Step 1: 写失败测试——paths.ts 资源路径解析**

```typescript
// desktop/src/main/__tests__/paths.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getAppPath: () => "/fake/app/path",
  },
}));

describe("paths", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("dev mode resolves relative to project root", async () => {
    const { resolveResource } = await import("../paths");
    const result = resolveResource("mcp-server/dist/index.js");
    expect(result).toContain("mcp-server");
    expect(result).toContain("dist");
    expect(result).toContain("index.js");
  });

  it("packaged mode resolves to process.resourcesPath", async () => {
    vi.doMock("electron", () => ({
      app: { isPackaged: true, getAppPath: () => "/app" },
    }));
    process.resourcesPath = "/fake/resources";
    const { resolveResource } = await import("../paths");
    const result = resolveResource("mcp-server/dist/index.js");
    expect(result).toBe("/fake/resources/mcp-server/dist/index.js");
    delete process.resourcesPath;
    vi.doUnmock("electron");
  });

  it("resolveMcpAdapterPath returns index.js path", async () => {
    const { resolveMcpAdapterPath } = await import("../paths");
    const result = resolveMcpAdapterPath();
    expect(result.endsWith("mcp-server/dist/index.js")).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `cd desktop && npx vitest run src/main/__tests__/paths.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 paths.ts**

```typescript
// desktop/src/main/paths.ts
import { app } from "electron";
import { join } from "node:path";
import { existsSync } from "node:fs";

export function resolveResource(relPath: string): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, relPath);
  }
  return join(app.getAppPath(), "..", relPath);
}

export function resolveMcpAdapterPath(): string {
  return resolveResource(join("mcp-server", "dist", "index.js"));
}

export function ensureMcpAdapterExists(): void {
  const path = resolveMcpAdapterPath();
  if (!existsSync(path)) {
    throw new Error(
      `MCP adapter not found at ${path}. Run "npm run build" in mcp-server/ first.`,
    );
  }
}
```

- [ ] **Step 4: 运行 paths 测试，确认通过**

Run: `cd desktop && npx vitest run src/main/__tests__/paths.test.ts`
Expected: PASS，3 个测试全绿。

- [ ] **Step 5: 写失败测试——hub-bridge 生命周期**

```typescript
// desktop/src/main/__tests__/hub-bridge.test.ts
import { describe, it, expect, afterEach } from "vitest";
import { startHubBridge, stopHubBridge, getHubUrl } from "../hub-bridge";

describe("hub-bridge", () => {
  afterEach(async () => {
    await stopHubBridge();
  });

  it("startHubBridge returns http URL with port", async () => {
    const url = await startHubBridge({ port: 0 });
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });

  it("getHubUrl returns started URL", async () => {
    const url = await startHubBridge({ port: 0 });
    expect(getHubUrl()).toBe(url);
  });

  it("getHubUrl throws before start", async () => {
    await stopHubBridge();
    expect(() => getHubUrl()).toThrow(/not started/i);
  });

  it("stopHubBridge stops the server", async () => {
    await startHubBridge({ port: 0 });
    await stopHubBridge();
    expect(() => getHubUrl()).toThrow(/not started/i);
  });
});
```

- [ ] **Step 6: 运行测试，确认失败**

Run: `cd desktop && npx vitest run src/main/__tests__/hub-bridge.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 7: 实现 hub-bridge.ts**

```typescript
// desktop/src/main/hub-bridge.ts
import { startHub, type HubHandle } from "../../../mcp-server/dist/hub.js";

let handle: HubHandle | null = null;
let hubUrl: string | null = null;

export interface HubBridgeOptions {
  port?: number;
  staticDir?: string;
}

export async function startHubBridge(opts: HubBridgeOptions = {}): Promise<string> {
  if (handle) {
    throw new Error("Hub already started");
  }
  handle = await startHub({ port: opts.port ?? 0, host: "127.0.0.1" });
  const address = handle.server.address();
  if (typeof address !== "object" || !address) {
    throw new Error("Hub server address unavailable");
  }
  hubUrl = `http://127.0.0.1:${address.port}`;
  console.log(`[moereview-desktop] Hub started at ${hubUrl}`);
  return hubUrl;
}

export function getHubUrl(): string {
  if (!hubUrl) {
    throw new Error("Hub not started");
  }
  return hubUrl;
}

export function isHubRunning(): boolean {
  return handle !== null;
}

export async function stopHubBridge(): Promise<void> {
  if (!handle) return;
  await handle.close();
  handle = null;
  hubUrl = null;
  console.log("[moereview-desktop] Hub stopped");
}
```

注意：`import { startHub } from "../../../mcp-server/dist/hub.js"` 这个路径需在 electron-vite 配置的 alias 中确认。如果 alias `@moereview/hub` 指向 `mcp-server/dist`，则改为 `import { startHub } from "@moereview/hub/hub.js"`。实测时以能解析为准。

- [ ] **Step 8: 运行 hub-bridge 测试，确认通过**

Run: `cd desktop && npx vitest run src/main/__tests__/hub-bridge.test.ts`
Expected: PASS，4 个测试全绿。

- [ ] **Step 9: 实现 single-instance.ts**

```typescript
// desktop/src/main/single-instance.ts
import { app, BrowserWindow } from "electron";

let mainWindow: BrowserWindow | null = null;

export function setupSingleInstance(win: BrowserWindow): boolean {
  mainWindow = win;
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    return false;
  }
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  return true;
}
```

- [ ] **Step 10: 改造 main/index.ts 集成 Hub**

```typescript
// desktop/src/main/index.ts
import { app, BrowserWindow } from "electron";
import { join } from "node:path";
import { startHubBridge, stopHubBridge, isHubRunning } from "./hub-bridge";
import { setupSingleInstance } from "./single-instance";
import { registerConfigIpc } from "./ipc/config";

let mainWindow: BrowserWindow | null = null;

app.whenReady().then(async () => {
  try {
    await startHubBridge({ port: 0 });
  } catch (err) {
    console.error("[moereview-desktop] Hub start failed:", err);
    app.quit();
    return;
  }

  registerConfigIpc();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
    },
  });

  if (!setupSingleInstance(mainWindow)) {
    app.quit();
    return;
  }

  mainWindow.once("ready-to-show", () => mainWindow?.show());

  if (process.env.ELECTRON_RENDERER_URL) {
    await mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    await mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("before-quit", async (event) => {
  if (isHubRunning()) {
    event.preventDefault();
    await stopHubBridge();
    app.quit();
  }
});
```

注意：`registerConfigIpc` 在 Task 6 才实现，这步先注释掉，Task 6 完成后取消注释。

- [ ] **Step 11: 构建 mcp-server（主进程依赖其 dist）**

Run: `cd mcp-server && npm run build`
Expected: `dist/hub.js` 等生成。

- [ ] **Step 12: 运行 desktop dev，验证 Hub + UI 联通**

Run: `cd desktop && npm run dev`
Expected:
- Electron 窗口打开
- 控制台输出 `[moereview-desktop] Hub started at http://127.0.0.1:<port>`
- UI 正常显示，WebSocket 连接成功

- [ ] **Step 13: Commit**

```bash
git add desktop/src/main/ desktop/src/main/__tests__/
git commit -m "feat(desktop): 主进程内嵌启动 Hub，动态端口，单实例锁"
```

---

## Task 5: preload 桥接层（暴露 Hub URL + 配置 API）

**Files:**
- Modify: `desktop/src/preload/index.ts`
- Create: `desktop/src/preload/index.d.ts`
- Create: `desktop/src/preload/__tests__/api.test.ts`

**为什么**：渲染进程需要拿到 Hub URL（动态端口）才能连 WebSocket；向导需要调用主进程的配置检测/写入 API。preload 是安全边界，必须用 contextBridge。

- [ ] **Step 1: 写失败测试——API 契约**

```typescript
// desktop/src/preload/__tests__/api.test.ts
import { describe, it, expect, vi } from "vitest";

vi.mock("electron", () => ({
  contextBridge: {
    exposeInMainWorld: vi.fn((name, api) => {
      (globalThis as any)[name] = api;
    }),
  },
  ipcRenderer: {
    invoke: vi.fn(),
    on: vi.fn(),
  },
}));

describe("preload API", () => {
  it("exposes moereviewDesktop with getHubUrl", async () => {
    await import("../index");
    const api = (globalThis as any).moereviewDesktop;
    expect(api).toBeDefined();
    expect(typeof api.getHubUrl).toBe("function");
  });

  it("exposes config API for MCP setup wizard", async () => {
    await import("../index");
    const api = (globalThis as any).moereviewDesktop;
    expect(api.config).toBeDefined();
    expect(typeof api.config.detectAgents).toBe("function");
    expect(typeof api.config.writeClaudeConfig).toBe("function");
    expect(typeof api.config.getAdapterPath).toBe("function");
  });

  it("exposes isFirstLaunch", async () => {
    await import("../index");
    const api = (globalThis as any).moereviewDesktop;
    expect(typeof api.isFirstLaunch).toBe("function");
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `cd desktop && npx vitest run src/preload/__tests__/api.test.ts`
Expected: FAIL，模块不存在或 API 不完整。

- [ ] **Step 3: 实现 preload/index.ts**

```typescript
// desktop/src/preload/index.ts
import { contextBridge, ipcRenderer } from "electron";

const api = {
  getHubUrl: (): Promise<string> => ipcRenderer.invoke("hub:getUrl"),
  isFirstLaunch: (): Promise<boolean> => ipcRenderer.invoke("app:isFirstLaunch"),
  markLaunched: (): Promise<void> => ipcRenderer.invoke("app:markLaunched"),
  config: {
    detectAgents: (): Promise<DetectedAgent[]> =>
      ipcRenderer.invoke("config:detectAgents"),
    writeClaudeConfig: (): Promise<WriteResult> =>
      ipcRenderer.invoke("config:writeClaude"),
    getAdapterPath: (): Promise<string> =>
      ipcRenderer.invoke("config:getAdapterPath"),
    readClaudeConfig: (): Promise<unknown | null> =>
      ipcRenderer.invoke("config:readClaude"),
  },
};

export interface DetectedAgent {
  id: string;
  name: string;
  configPath: string;
  installed: boolean;
}

export interface WriteResult {
  ok: boolean;
  configPath?: string;
  error?: string;
  backupPath?: string;
}

contextBridge.exposeInMainWorld("moereviewDesktop", api);
```

- [ ] **Step 4: 创建 preload/index.d.ts（渲染进程类型声明）**

```typescript
// desktop/src/preload/index.d.ts
export interface DetectedAgent {
  id: string;
  name: string;
  configPath: string;
  installed: boolean;
}

export interface WriteResult {
  ok: boolean;
  configPath?: string;
  error?: string;
  backupPath?: string;
}

export interface MoereviewDesktopAPI {
  getHubUrl(): Promise<string>;
  isFirstLaunch(): Promise<boolean>;
  markLaunched(): Promise<void>;
  config: {
    detectAgents(): Promise<DetectedAgent[]>;
    writeClaudeConfig(): Promise<WriteResult>;
    getAdapterPath(): Promise<string>;
    readClaudeConfig(): Promise<unknown | null>;
  };
}

declare global {
  interface Window {
    moereviewDesktop: MoereviewDesktopAPI;
  }
}
```

- [ ] **Step 5: 运行测试，确认通过**

Run: `cd desktop && npx vitest run src/preload/__tests__/api.test.ts`
Expected: PASS，3 个测试全绿。

- [ ] **Step 6: Commit**

```bash
git add desktop/src/preload/
git commit -m "feat(desktop): preload 桥接层，暴露 Hub URL 和 MCP 配置 API"
```

---

## Task 6: MCP 配置向导后端（Agent 检测 + Claude 写入）

**Files:**
- Create: `desktop/src/main/mcp/types.ts`
- Create: `desktop/src/main/mcp/detector.ts`
- Create: `desktop/src/main/mcp/claude.ts`
- Create: `desktop/src/main/ipc/config.ts`
- Modify: `desktop/src/main/index.ts`（取消 Task 4 注释的 registerConfigIpc）
- Test: `desktop/src/main/__tests__/mcp-detector.test.ts`
- Test: `desktop/src/main/__tests__/claude-writer.test.ts`

**为什么**：向导核心逻辑——检测 Claude Desktop 是否安装、读写其配置文件。原子写 + 备份 + 只合并 moereview 条目，不覆盖其他 MCP server。

- [ ] **Step 1: 写失败测试——detector 检测逻辑**

```typescript
// desktop/src/main/__tests__/mcp-detector.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

vi.mock("electron", () => ({
  app: {
    getPath: (name: string) => {
      if (name === "home") return tmpdir();
      return tmpdir();
    },
  },
}));

describe("detectAgents", () => {
  const fakeClaudeDir = join(tmpdir(), "fake-claude-test");
  const fakeClaudeConfig = join(fakeClaudeDir, "claude_desktop_config.json");

  beforeEach(async () => {
    await fs.rm(fakeClaudeDir, { recursive: true, force: true });
  });

  afterEach(async () => {
    await fs.rm(fakeClaudeDir, { recursive: true, force: true });
  });

  it("returns Claude entry with installed=false when config missing", async () => {
    const { detectAgents } = await import("../mcp/detector");
    const agents = await detectAgents();
    const claude = agents.find((a) => a.id === "claude");
    expect(claude).toBeDefined();
    expect(claude!.installed).toBe(false);
  });

  it("returns Claude entry with installed=true when config exists", async () => {
    await fs.mkdir(fakeClaudeDir, { recursive: true });
    await fs.writeFile(fakeClaudeConfig, "{}", "utf-8");

    vi.doMock("electron", () => ({
      app: { getPath: () => fakeClaudeDir },
    }));
    const { detectAgents } = await import("../mcp/detector");
    const agents = await detectAgents();
    const claude = agents.find((a) => a.id === "claude");
    expect(claude!.installed).toBe(true);
    vi.doUnmock("electron");
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `cd desktop && npx vitest run src/main/__tests__/mcp-detector.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 mcp/types.ts**

```typescript
// desktop/src/main/mcp/types.ts
export interface DetectedAgent {
  id: string;
  name: string;
  configPath: string;
  installed: boolean;
}

export interface WriteResult {
  ok: boolean;
  configPath?: string;
  backupPath?: string;
  error?: string;
}

export interface ClaudeConfig {
  mcpServers?: Record<string, unknown>;
  [key: string]: unknown;
}
```

- [ ] **Step 4: 实现 mcp/detector.ts**

```typescript
// desktop/src/main/mcp/detector.ts
import { app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import type { DetectedAgent } from "./types";

export function getClaudeConfigPath(): string {
  switch (process.platform) {
    case "win32":
      return join(app.getPath("appData"), "Claude", "claude_desktop_config.json");
    case "darwin":
      return join(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
    case "linux":
      return join(homedir(), ".config", "Claude", "claude_desktop_config.json");
    default:
      return join(app.getPath("appData"), "Claude", "claude_desktop_config.json");
  }
}

export function detectAgents(): DetectedAgent[] {
  const claudePath = getClaudeConfigPath();
  return [
    {
      id: "claude",
      name: "Claude Desktop",
      configPath: claudePath,
      installed: existsSync(claudePath),
    },
  ];
}
```

- [ ] **Step 5: 运行 detector 测试，确认通过**

Run: `cd desktop && npx vitest run src/main/__tests__/mcp-detector.test.ts`
Expected: PASS。

- [ ] **Step 6: 写失败测试——claude writer 合并逻辑**

```typescript
// desktop/src/main/__tests__/claude-writer.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const testDir = join(tmpdir(), "moereview-claude-test");
const testConfigPath = join(testDir, "claude_desktop_config.json");

describe("writeClaudeMcpConfig", () => {
  beforeEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("creates config when not exists", async () => {
    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(testConfigPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);
    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.moereview).toBeDefined();
    expect(content.mcpServers.moereview.command).toBe("node");
    expect(content.mcpServers.moereview.args).toEqual(["/fake/adapter.js"]);
  });

  it("preserves existing mcpServers", async () => {
    const existing = {
      mcpServers: {
        other: { command: "npx", args: ["other-server"] },
      },
      globalShortcut: "Ctrl+Space",
    };
    await fs.writeFile(testConfigPath, JSON.stringify(existing), "utf-8");

    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(testConfigPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);

    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.other).toBeDefined();
    expect(content.mcpServers.moereview).toBeDefined();
    expect(content.globalShortcut).toBe("Ctrl+Space");
  });

  it("overwrites existing moereview entry", async () => {
    const existing = {
      mcpServers: {
        moereview: { command: "old-node", args: ["old-path"] },
      },
    };
    await fs.writeFile(testConfigPath, JSON.stringify(existing), "utf-8");

    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    await writeClaudeMcpConfig(testConfigPath, "/new/adapter.js");
    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.moereview.args).toEqual(["/new/adapter.js"]);
  });

  it("creates backup before writing", async () => {
    await fs.writeFile(testConfigPath, '{"old": true}', "utf-8");
    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(testConfigPath, "/fake/adapter.js");
    expect(result.backupPath).toBeDefined();
    const backup = await fs.readFile(result.backupPath!, "utf-8");
    expect(backup).toBe('{"old": true}');
  });

  it("includes MOEREVIEW_HUB_URL env when hubUrl provided", async () => {
    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(
      testConfigPath,
      "/fake/adapter.js",
      "http://127.0.0.1:54321",
    );
    expect(result.ok).toBe(true);
    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.moereview.env.MOEREVIEW_HUB_URL).toBe(
      "http://127.0.0.1:54321",
    );
  });
});
```

- [ ] **Step 7: 运行测试，确认失败**

Run: `cd desktop && npx vitest run src/main/__tests__/claude-writer.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 8: 实现 mcp/claude.ts**

```typescript
// desktop/src/main/mcp/claude.ts
import { promises as fs, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { ClaudeConfig, WriteResult } from "./types";

export async function writeClaudeMcpConfig(
  configPath: string,
  adapterPath: string,
  hubUrl?: string,
): Promise<WriteResult> {
  let backupPath: string | undefined;
  try {
    let config: ClaudeConfig = {};
    if (existsSync(configPath)) {
      const raw = await fs.readFile(configPath, "utf-8");
      config = JSON.parse(raw) as ClaudeConfig;
      backupPath = configPath + ".moereview.bak";
      await fs.copyFile(configPath, backupPath);
    }

    config.mcpServers = config.mcpServers ?? {};
    config.mcpServers.moereview = {
      command: "node",
      args: [adapterPath],
      ...(hubUrl ? { env: { MOEREVIEW_HUB_URL: hubUrl } } : {}),
    };

    await fs.mkdir(dirname(configPath), { recursive: true });
    const tmpPath = configPath + ".tmp";
    await fs.writeFile(tmpPath, JSON.stringify(config, null, 2), "utf-8");
    await fs.rename(tmpPath, configPath);

    return { ok: true, configPath, backupPath };
  } catch (err) {
    return {
      ok: false,
      configPath,
      backupPath,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function readClaudeConfig(
  configPath: string,
): Promise<ClaudeConfig | null> {
  if (!existsSync(configPath)) return null;
  const raw = await fs.readFile(configPath, "utf-8");
  return JSON.parse(raw) as ClaudeConfig;
}
```

- [ ] **Step 9: 运行 claude-writer 测试，确认通过**

Run: `cd desktop && npx vitest run src/main/__tests__/claude-writer.test.ts`
Expected: PASS，5 个测试全绿。

- [ ] **Step 10: 实现 ipc/config.ts**

```typescript
// desktop/src/main/ipc/config.ts
import { ipcMain, app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promises as fs } from "node:fs";
import { detectAgents, getClaudeConfigPath } from "../mcp/detector";
import { writeClaudeMcpConfig, readClaudeConfig } from "../mcp/claude";
import { resolveMcpAdapterPath } from "../paths";
import { getHubUrl } from "../hub-bridge";

export function registerConfigIpc(): void {
  ipcMain.handle("config:detectAgents", () => detectAgents());

  ipcMain.handle("config:writeClaude", async () => {
    const adapterPath = resolveMcpAdapterPath();
    let hubUrl: string | undefined;
    try {
      hubUrl = getHubUrl();
    } catch {
      hubUrl = undefined;
    }
    return writeClaudeMcpConfig(getClaudeConfigPath(), adapterPath, hubUrl);
  });

  ipcMain.handle("config:getAdapterPath", () => resolveMcpAdapterPath());

  ipcMain.handle("config:readClaude", async () => {
    return readClaudeConfig(getClaudeConfigPath());
  });

  ipcMain.handle("hub:getUrl", () => {
    try {
      return getHubUrl();
    } catch {
      return null;
    }
  });

  ipcMain.handle("app:isFirstLaunch", () => {
    const flagFile = join(app.getPath("userData"), ".launched");
    return !existsSync(flagFile);
  });

  ipcMain.handle("app:markLaunched", async () => {
    const flagFile = join(app.getPath("userData"), ".launched");
    await fs.writeFile(flagFile, "1", "utf-8");
  });
}
```

- [ ] **Step 11: 在 main/index.ts 取消注释 registerConfigIpc**

Task 4 Step 10 中 `registerConfigIpc()` 是注释的，这步取消注释。确认 import 已在 Task 4 加好。

- [ ] **Step 12: 运行全部 desktop 测试**

Run: `cd desktop && npx vitest run`
Expected: 所有测试通过。

- [ ] **Step 13: Commit**

```bash
git add desktop/src/main/mcp/ desktop/src/main/ipc/ desktop/src/main/__tests__/ desktop/src/main/index.ts
git commit -m "feat(desktop): MCP 配置向导后端，Agent 检测与 Claude 配置写入"
```

---

## Task 7: 配置向导 UI（frontend-design 风格）

**Files:**
- Create: `desktop/src/renderer/src/SetupWizard.tsx`
- Create: `desktop/src/renderer/src/DesktopBootstrap.tsx`
- Create: `desktop/src/renderer/src/styles.css`
- Modify: `desktop/src/renderer/src/main.tsx`（用 DesktopBootstrap 包裹 App）

**为什么**：首次启动弹向导，3 次点击完成 MCP 配置。UI 要体现 MoeReview 品牌识别度，避免通用 AI 审美。

### 设计方向（frontend-design）

- **美学方向**：编辑感/学术杂志风（editorial/magazine）。契合"学习工作台"定位，区别于通用 AI 工具的紫色渐变套壳。
- **字体**：标题用 Fraunces（衬线，有学术气质），正文用 IBM Plex Sans（人文几何感），代码用 JetBrains Mono。避开 Inter/Roboto。
- **配色**：主色墨绿（#1a3a2e，沉稳学术），强调色暖橙（#e85d2f，知识火花），背景米白（#faf8f3，纸张感），深色模式用深咖+米白文字。
- **布局**：不对称，向导步骤用大号衬线数字 + 留白，每步聚焦一个动作。
- **动效**：步骤切换用 CSS transform + opacity 渐显。

- [ ] **Step 1: 创建 styles.css（向导专属样式）**

```css
/* desktop/src/renderer/src/styles.css */
@import url("https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap");

:root {
  --mr-paper: #faf8f3;
  --mr-ink: #1a3a2e;
  --mr-spark: #e85d2f;
  --mr-muted: #6b6557;
  --mr-line: #d8d2c4;
  --mr-font-display: "Fraunces", Georgia, serif;
  --mr-font-body: "IBM Plex Sans", system-ui, sans-serif;
  --mr-font-mono: "JetBrains Mono", ui-monospace, monospace;
}

@media (prefers-color-scheme: dark) {
  :root {
    --mr-paper: #1f1a14;
    --mr-ink: #e8e2d0;
    --mr-muted: #a89e87;
    --mr-line: #3a3328;
  }
}

.wizard-root {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  background: var(--mr-paper);
  font-family: var(--mr-font-body);
  color: var(--mr-ink);
}

.wizard-card {
  width: min(640px, 90vw);
  padding: 48px 56px;
  background: var(--mr-paper);
  border: 1px solid var(--mr-line);
}

.wizard-step-num {
  font-family: var(--mr-font-display);
  font-size: 72px;
  font-weight: 400;
  line-height: 1;
  color: var(--mr-spark);
  letter-spacing: -0.02em;
}

.wizard-title {
  font-family: var(--mr-font-display);
  font-size: 28px;
  font-weight: 500;
  margin: 16px 0 8px;
  letter-spacing: -0.01em;
}

.wizard-subtitle {
  font-size: 14px;
  color: var(--mr-muted);
  margin: 0 0 32px;
  line-height: 1.6;
}

.agent-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 0;
  border-bottom: 1px solid var(--mr-line);
}

.agent-row:last-child {
  border-bottom: none;
}

.agent-status {
  margin-left: auto;
  font-family: var(--mr-font-mono);
  font-size: 12px;
  padding: 4px 10px;
  border: 1px solid var(--mr-line);
}

.agent-status[data-installed="true"] {
  color: var(--mr-ink);
  border-color: var(--mr-ink);
}

.agent-status[data-installed="false"] {
  color: var(--mr-muted);
}

.wizard-actions {
  display: flex;
  gap: 16px;
  margin-top: 40px;
  align-items: center;
}

.wizard-btn {
  font-family: var(--mr-font-body);
  font-size: 14px;
  padding: 12px 24px;
  border: 1px solid var(--mr-ink);
  background: var(--mr-ink);
  color: var(--mr-paper);
  cursor: pointer;
  transition: opacity 120ms ease;
}

.wizard-btn:hover:not(:disabled) {
  opacity: 0.85;
}

.wizard-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.wizard-btn-ghost {
  background: transparent;
  color: var(--mr-ink);
}

.wizard-diff {
  font-family: var(--mr-font-mono);
  font-size: 12px;
  background: var(--mr-line);
  padding: 16px;
  margin: 16px 0;
  overflow-x: auto;
  white-space: pre;
  color: var(--mr-ink);
}

.wizard-success-icon {
  font-family: var(--mr-font-display);
  font-size: 64px;
  color: var(--mr-spark);
}
```

- [ ] **Step 2: 创建 SetupWizard.tsx**

```tsx
// desktop/src/renderer/src/SetupWizard.tsx
import { useState, useEffect } from "react";
import type { DetectedAgent, WriteResult } from "../../preload";
import "./styles.css";

type Step = "detect" | "confirm" | "writing" | "done" | "error";

export function SetupWizard({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState<Step>("detect");
  const [agents, setAgents] = useState<DetectedAgent[]>([]);
  const [writeResult, setWriteResult] = useState<WriteResult | null>(null);
  const [existingConfig, setExistingConfig] = useState<unknown>(null);

  useEffect(() => {
    window.moereviewDesktop.config.detectAgents().then(setAgents);
    window.moereviewDesktop.config.readClaudeConfig().then(setExistingConfig);
  }, []);

  const claude = agents.find((a) => a.id === "claude");
  const canWrite = claude?.installed ?? false;

  const handleWrite = async () => {
    setStep("writing");
    const result = await window.moereviewDesktop.config.writeClaudeConfig();
    setWriteResult(result);
    setStep(result.ok ? "done" : "error");
  };

  const adapterPath = window.moereviewDesktop.config.getAdapterPath();

  return (
    <div className="wizard-root">
      <div className="wizard-card">
        {step === "detect" && (
          <DetectStep
            agents={agents}
            canWrite={canWrite}
            onNext={() => setStep("confirm")}
            onSkip={onComplete}
          />
        )}
        {step === "confirm" && (
          <ConfirmStep
            claude={claude}
            existingConfig={existingConfig}
            adapterPath={adapterPath}
            onBack={() => setStep("detect")}
            onConfirm={handleWrite}
          />
        )}
        {step === "writing" && <WritingStep />}
        {step === "done" && (
          <DoneStep result={writeResult} onComplete={onComplete} />
        )}
        {step === "error" && (
          <ErrorStep result={writeResult} onRetry={() => setStep("confirm")} />
        )}
      </div>
    </div>
  );
}

function DetectStep({
  agents,
  canWrite,
  onNext,
  onSkip,
}: {
  agents: DetectedAgent[];
  canWrite: boolean;
  onNext: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <div className="wizard-step-num">1</div>
      <h2 className="wizard-title">检测你的 AI 助手</h2>
      <p className="wizard-subtitle">
        MoeReview 需要 Agent 负责讲解和出题。我们会自动检测你已装的客户端。
      </p>
      {agents.map((a) => (
        <div key={a.id} className="agent-row">
          <span>{a.name}</span>
          <span className="agent-status" data-installed={a.installed}>
            {a.installed ? "已安装" : "未检测到"}
          </span>
        </div>
      ))}
      <div className="wizard-actions">
        <button className="wizard-btn" disabled={!canWrite} onClick={onNext}>
          下一步
        </button>
        <button className="wizard-btn wizard-btn-ghost" onClick={onSkip}>
          稍后配置
        </button>
      </div>
    </>
  );
}

function ConfirmStep({
  claude,
  existingConfig,
  adapterPath,
  onBack,
  onConfirm,
}: {
  claude?: DetectedAgent;
  existingConfig: unknown;
  adapterPath: string | PromiseLike<string>;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const [path, setPath] = useState("");
  useEffect(() => {
    Promise.resolve(adapterPath).then(setPath);
  }, [adapterPath]);

  const newConfig = {
    mcpServers: {
      moereview: { command: "node", args: [path] },
    },
  };

  return (
    <>
      <div className="wizard-step-num">2</div>
      <h2 className="wizard-title">确认配置写入</h2>
      <p className="wizard-subtitle">
        将在 <code>{claude?.configPath}</code> 合并 moereview 条目。原配置会备份为
        .moereview.bak。
      </p>
      <div className="wizard-diff">
        {JSON.stringify(newConfig, null, 2)}
      </div>
      <div className="wizard-actions">
        <button className="wizard-btn wizard-btn-ghost" onClick={onBack}>
          返回
        </button>
        <button className="wizard-btn" onClick={onConfirm}>
          写入配置
        </button>
      </div>
    </>
  );
}

function WritingStep() {
  return (
    <>
      <div className="wizard-step-num">·</div>
      <h2 className="wizard-title">正在写入配置...</h2>
    </>
  );
}

function DoneStep({
  result,
  onComplete,
}: {
  result: WriteResult | null;
  onComplete: () => void;
}) {
  return (
    <>
      <div className="wizard-success-icon">✓</div>
      <h2 className="wizard-title">配置完成</h2>
      <p className="wizard-subtitle">
        请重启 Claude Desktop 使配置生效。重启后，在 Claude 中说"用 MoeReview
        开始复习"即可。
        {result?.backupPath && (
          <>
            <br />
            原配置备份：{result.backupPath}
          </>
        )}
      </p>
      <div className="wizard-actions">
        <button className="wizard-btn" onClick={onComplete}>
          进入工作台
        </button>
      </div>
    </>
  );
}

function ErrorStep({
  result,
  onRetry,
}: {
  result: WriteResult | null;
  onRetry: () => void;
}) {
  return (
    <>
      <div className="wizard-step-num">!</div>
      <h2 className="wizard-title">写入失败</h2>
      <p className="wizard-subtitle">{result?.error ?? "未知错误"}</p>
      <div className="wizard-actions">
        <button className="wizard-btn" onClick={onRetry}>
          重试
        </button>
      </div>
    </>
  );
}
```

- [ ] **Step 3: 创建 DesktopBootstrap.tsx**

```tsx
// desktop/src/renderer/src/DesktopBootstrap.tsx
import { useState, useEffect } from "react";
import { SetupWizard } from "./SetupWizard";

export function DesktopBootstrap({ children }: { children: React.ReactNode }) {
  const [hubUrl, setHubUrl] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const url = await window.moereviewDesktop.getHubUrl();
      (window as any).__MOEREVIEW_HUB_URL__ = url;
      setHubUrl(url);

      const first = await window.moereviewDesktop.isFirstLaunch();
      if (first) {
        setShowWizard(true);
      }

      setReady(true);
    })();
  }, []);

  const handleWizardComplete = async () => {
    setShowWizard(false);
    await window.moereviewDesktop.markLaunched();
  };

  if (!ready) {
    return <div style={{ padding: 40, fontFamily: "system-ui" }}>加载中...</div>;
  }

  return (
    <>
      {hubUrl && children}
      {showWizard && <SetupWizard onComplete={handleWizardComplete} />}
    </>
  );
}
```

- [ ] **Step 4: 改造 renderer/src/main.tsx**

```tsx
// desktop/src/renderer/src/main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "@web/App";
import { DesktopBootstrap } from "./DesktopBootstrap";
import "@web/index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DesktopBootstrap>
      <App />
    </DesktopBootstrap>
  </StrictMode>
);
```

- [ ] **Step 5: 运行 desktop dev，验证向导弹出**

Run:
```bash
cd mcp-server && npm run build
cd ../desktop && npm run dev
```
Expected:
- 首次启动弹出向导（步骤1检测）
- Claude Desktop 已装则显示"已安装"，可下一步
- 确认页展示配置 diff
- 写入后显示完成页
- 进入工作台后 WebSocket 连接成功

- [ ] **Step 6: 验证写入的 Claude 配置正确**

手动检查 `%APPDATA%\Claude\claude_desktop_config.json`，确认：
- `mcpServers.moereview` 存在
- 其他 MCP server（如有）保留
- `.moereview.bak` 备份存在

- [ ] **Step 7: 重启 Claude Desktop，验证 MCP 工具可用**

在 Claude Desktop 中说"用 MoeReview 开始复习"，确认：
- Claude 列出 moereview 工具
- 调用 `prepare_turn` 成功
- MoeReview 桌面窗口收到连接

- [ ] **Step 8: Commit**

```bash
git add desktop/src/renderer/
git commit -m "feat(desktop): 配置向导 UI，学术杂志风设计，3 步完成 Claude MCP 配置"
```

---

## Task 8: 打包配置（electron-builder NSIS）

**Files:**
- Create: `desktop/electron-builder.yml`
- Create: `desktop/build/icon.ico`（占位）
- Modify: `desktop/package.json`（确认 package 脚本）

**为什么**：生成可分发的 Windows 安装包，把 mcp-server/dist 作为 extraResources 打包。

- [ ] **Step 1: 创建 electron-builder.yml**

```yaml
# desktop/electron-builder.yml
appId: com.moereview.desktop
productName: MoeReview
copyright: Copyright © 2026 MoeReview
directories:
  output: release
  buildResources: build
files:
  - out/main/**/*
  - out/preload/**/*
  - out/renderer/**/*
  - package.json
  - "!**/.vscode/*"
  - "!**/*.map"
extraResources:
  - from: ../mcp-server/dist
    to: mcp-server/dist
    filter: ["**/*"]
win:
  target:
    - target: nsis
      arch: [x64]
  icon: build/icon.ico
nsis:
  oneClick: false
  perMachine: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  createStartMenuShortcut: true
  shortcutName: MoeReview
  installerIcon: build/icon.ico
  uninstallerIcon: build/icon.ico
```

- [ ] **Step 2: 准备 icon.ico**

如果 `desktop/build/icon.ico` 不存在，用任意 256x256 PNG 转换（在线工具或 ImageMagick）。MVP 档可用项目现有的 `web/public/favicon.svg` 转换。

Run（PowerShell，若有 ImageMagick）:
```powershell
magick convert E:\WebProject\LearnBuddy\MoeReview\web\public\favicon.svg -resize 256x256 E:\WebProject\LearnBuddy\MoeReview\desktop\build\icon.ico
```

若无 ImageMagick，手动准备一个 256x256 的 .ico 文件放到 `desktop/build/icon.ico`。

- [ ] **Step 3: 验证 package 脚本**

确认 `desktop/package.json` 的 scripts 已有：
```json
"package": "electron-vite build && electron-builder --win",
"package:dir": "electron-vite build && electron-builder --win --dir"
```

- [ ] **Step 4: 构建 mcp-server（extraResources 依赖）**

Run: `cd mcp-server && npm run build`
Expected: `dist/` 生成。

- [ ] **Step 5: 运行打包（dir 模式先验证）**

Run:
```bash
cd desktop
npm run package:dir
```
Expected: `desktop/release/win-unpacked/` 生成，内含 `MoeReview.exe` 和 `resources/mcp-server/dist/`。

- [ ] **Step 6: 验证 unpacked 版可运行**

双击 `desktop/release/win-unpacked/MoeReview.exe`：
- 窗口打开
- Hub 启动（控制台输出端口）
- UI 正常
- 向导弹出（如果是新机器首次运行）

- [ ] **Step 7: 运行完整打包（NSIS 安装包）**

Run: `cd desktop && npm run package`
Expected: `desktop/release/MoeReview-Setup-0.1.0.exe` 生成。

- [ ] **Step 8: 在干净环境验证安装包**

把 `MoeReview-Setup-0.1.0.exe` 拷到另一台 Windows 机器（或虚拟机），双击安装：
- 安装目录可选
- 安装后桌面/开始菜单有快捷方式
- 启动后正常运行

- [ ] **Step 9: Commit**

```bash
git add desktop/electron-builder.yml desktop/build/ desktop/package.json
git commit -m "feat(desktop): electron-builder NSIS 打包配置，生成可分发安装包"
```

---

## Task 9: 端到端验证与文档

**Files:**
- Modify: `README.md`（新增"桌面版"章节）
- Create: `docs/desktop-usage.md`（桌面版使用说明）

**为什么**：验证全链路，更新文档让用户知道怎么用桌面版。

- [ ] **Step 1: 端到端手动验证清单**

在干净 Windows 环境（最好虚拟机）执行：

- [ ] 双击 `MoeReview-Setup-0.1.0.exe` 安装成功
- [ ] 桌面快捷方式启动 MoeReview
- [ ] 首次启动弹出向导
- [ ] 向导检测到 Claude Desktop（需先装 Claude）
- [ ] 向导写入配置，提示重启 Claude
- [ ] 重启 Claude 后，moereview 工具可用
- [ ] Claude 中说"用 MoeReview 开始复习"，桌面窗口响应
- [ ] 关闭 MoeReview 窗口，进程退出干净（任务管理器无残留）
- [ ] 再次启动，不弹向导（.launched 标记生效）
- [ ] 端口动态分配，无冲突

- [ ] **Step 2: 运行所有测试套件**

Run:
```bash
cd mcp-server && npx vitest run
cd ../web && npx vitest run
cd ../desktop && npx vitest run
```
Expected: 三套测试全绿。

- [ ] **Step 3: 运行 lint**

Run:
```bash
cd web && npm run lint
```
Expected: 无错误。

- [ ] **Step 4: Web Interface Guidelines 审查（web-design-guidelines skill）**

使用 web-design-guidelines skill 审查以下文件：
- `desktop/src/renderer/src/SetupWizard.tsx`
- `desktop/src/renderer/src/DesktopBootstrap.tsx`
- `desktop/src/renderer/src/styles.css`

修复发现的问题。

- [ ] **Step 5: 更新 README.md，新增桌面版章节**

在 README.md "快速启动" 章节后，插入：

```markdown
## 桌面版（推荐新用户）

如果你不想配置 Node.js 和 MCP，可以直接下载桌面版：

1. 从 Releases 下载 `MoeReview-Setup-x.x.x.exe`。
2. 双击安装。
3. 启动 MoeReview，首次会弹出配置向导。
4. 向导自动检测 Claude Desktop 并一键写入 MCP 配置。
5. 重启 Claude Desktop，说"用 MoeReview 开始复习"即可。

桌面版适合不熟悉命令行的用户。开发者仍可使用源码方式（见下文）。
```

- [ ] **Step 6: 创建 docs/desktop-usage.md**

```markdown
# MoeReview 桌面版使用说明

## 安装

1. 下载 `MoeReview-Setup-x.x.x.exe`。
2. 双击运行，选择安装目录。
3. 安装完成后，桌面和开始菜单会出现 MoeReview 快捷方式。

## 首次配置

1. 启动 MoeReview。
2. 配置向导自动检测已装的 AI 客户端。
3. 确认写入 Claude Desktop 配置。
4. 重启 Claude Desktop。

## 日常使用

- 双击桌面图标启动 MoeReview。
- 在 Claude Desktop 中发起复习请求。
- MoeReview 窗口显示学习内容、题目、结果。

## 数据存储

桌面版数据仍在 `~/.examforge/`（与源码版一致，可互通）。

## 卸载

通过"控制面板 > 程序和功能"卸载。数据目录需手动删除。

## 常见问题

### Claude Desktop 没检测到

确保 Claude Desktop 已正常安装并运行过一次（配置文件才会生成）。手动路径：
`%APPDATA%\Claude\claude_desktop_config.json`

### 端口被占用

桌面版使用动态端口，一般不会冲突。如遇问题，关闭其他占用 3456 的进程。

### MCP 工具不出现

重启 Claude Desktop 后仍无 moereview 工具，检查配置文件是否包含 `mcpServers.moereview` 条目。
```

- [ ] **Step 7: Commit**

```bash
git add README.md docs/desktop-usage.md
git commit -m "docs: 新增桌面版使用说明"
```

---

## 验证步骤（整体）

完成所有 Task 后，执行以下验证：

1. **单元测试全绿**：
   ```bash
   cd mcp-server && npx vitest run
   cd ../web && npx vitest run
   cd ../desktop && npx vitest run
   ```

2. **端到端手动验证**（Task 9 Step 1 的清单）

3. **打包验证**：
   ```bash
   cd desktop && npm run package
   ```
   生成 `MoeReview-Setup-0.1.0.exe`，在干净环境安装运行。

4. **向后兼容验证**：
   ```bash
   cd mcp-server && npm run hub  # 命令行入口仍可用
   ```
   源码版用户不受影响。

---

## 为完整档铺路的设计点

MVP 实施时，以下设计为后续完整档预留接口：

1. **`detectAgents()` 返回数组**：MVP 只含 Claude，完整档加 Cursor/Codex/Trae 只需扩展此函数。
2. **`writeClaudeMcpConfig` 独立函数**：完整档加 `writeCursorMcpConfig`、`writeCodexMcpConfig`（TOML，需引入 `@iarna/toml`）。
3. **preload `config` 对象**：已设计为可扩展，加 `writeCursorConfig` 等方法即可。
4. **Hub 端口参数化**：已支持 `port: 0` 动态分配，完整档可直接启用。
5. **adapter 路径解析**：`resolveMcpAdapterPath()` 已抽象，完整档若打包 node 二进制，只需改此函数。
6. **向导 UI 步骤状态机**：`Step` 类型已设计为可扩展，加"选择 Agent"步骤支持多 Agent。

---

## Self-Review 检查

**1. Spec 覆盖**：
- 阶段 1 Electron 化：Task 1-5, 8 ✓
- 阶段 2 Claude 向导：Task 6-7 ✓
- 门槛 9→3：Task 8 打包后，双击安装 + 向导一键配置 ✓
- TDD：每个 Task 都有"写失败测试→运行失败→实现→运行通过" ✓
- frontend-design 风格：Task 7 有明确美学方向和字体/配色 ✓

**2. Placeholder 扫描**：无 TBD/TODO，每个 Step 都有完整代码。

**3. 类型一致性**：
- `DetectedAgent` 在 preload/index.d.ts、mcp/types.ts、SetupWizard.tsx 一致
- `WriteResult` 同上
- `HubHandle`/`HubOptions` 在 hub.ts 导出，hub-bridge.ts 引用
- `getHubUrl()` 在 hub-bridge.ts、ipc/config.ts、preload 一致

---

## 执行交接

**Plan complete. Two execution options:**

**1. Subagent-Driven (recommended)** - 每个 Task 派发独立 subagent，任务间审查，快速迭代

**2. Inline Execution** - 在当前会话顺序执行，带检查点审查

**选哪种？**
