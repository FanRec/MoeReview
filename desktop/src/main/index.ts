// desktop/src/main/index.ts
import { app, BrowserWindow, Menu, ipcMain, nativeImage } from "electron";
import { join } from "node:path";
import { startHubBridge, stopHubBridge, isHubRunning } from "./hub-bridge";
import { setupSingleInstance } from "./single-instance";
import { registerConfigIpc } from "./ipc/config";
import { createTray, destroyTray, isQuitting, markQuitting } from "./tray";

let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;

/** 启动闪屏:Hub 启动期间显示,避免白屏 */
function createSplashWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 320,
    height: 200,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    center: true,
    show: true,
    transparent: false,
    backgroundColor: "#f6f8fb",
    skipTaskbar: true,
    alwaysOnTop: false,
  });
  win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(SPLASH_HTML));
  return win;
}

const SPLASH_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;display:flex;align-items:center;justify-content:center;
    background:#f6f8fb;font-family:-apple-system,"Segoe UI","PingFang SC",sans-serif;color:#1f2328;}
  .wrap{text-align:center;}
  .logo{font-size:22px;font-weight:600;letter-spacing:0.5px;margin-bottom:4px;}
  .sub{font-size:12px;color:#57606a;margin-bottom:18px;}
  .spin{width:28px;height:28px;border:3px solid #d0d7de;border-top-color:#5aa09a;border-radius:50%;
    animation:s 0.8s linear infinite;margin:0 auto;}
  @keyframes s{to{transform:rotate(360deg)}}
</style></head><body><div class="wrap">
  <div class="logo">MoeReview</div>
  <div class="sub">正在准备学习工作台…</div>
  <div class="spin"></div>
</div></body></html>`;

app.whenReady().then(async () => {
  // 启动闪屏:先显示,Hub 启动期间用户不会看到白屏
  splashWindow = createSplashWindow();

  try {
    await startHubBridge({ port: 0 });
  } catch (err) {
    console.error("[moereview-desktop] Hub start failed:", err);
    splashWindow?.close();
    app.quit();
    return;
  }

  // 去掉 Electron 默认菜单栏(File/Edit/View/Window/Help),桌面端不需要
  Menu.setApplicationMenu(null);

  registerConfigIpc();
  registerWindowControlsIpc();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false, // 等 ready-to-show 再显示,避免白屏
    backgroundColor: "#f6f8fb",
    title: "MoeReview",
    autoHideMenuBar: true,
    frame: false, // 自定义标题栏(frameless)
    webPreferences: {
      preload: join(__dirname, "../preload/index.mjs"),
      contextIsolation: true,
      sandbox: false,
    },
  });

  // 系统托盘:关闭窗口时最小化到托盘,Hub 后台不中断
  createTray(() => mainWindow);

  // 关闭窗口 → 最小化到托盘(除非用户从托盘菜单"退出")
  mainWindow.on("close", (event) => {
    if (!isQuitting()) {
      event.preventDefault();
      mainWindow?.hide();
    }
    // quitting=true 时放行,真正关闭
  });

  // 最大化状态变化 → 通知 renderer 切换按钮图标
  mainWindow.on("maximize", () => mainWindow?.webContents.send("window:maximizeChange", true));
  mainWindow.on("unmaximize", () => mainWindow?.webContents.send("window:maximizeChange", false));

  mainWindow.once("ready-to-show", () => {
    splashWindow?.close();
    splashWindow = null;
    mainWindow?.show();
  });

  if (!setupSingleInstance(mainWindow)) {
    app.quit();
    return;
  }

  if (process.env.ELECTRON_RENDERER_URL) {
    await mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    await mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
});

/** 窗口控制 IPC:renderer 标题栏按钮通过此通道调用 */
function registerWindowControlsIpc(): void {
  ipcMain.handle("window:minimize", () => mainWindow?.minimize());
  ipcMain.handle("window:toggleMaximize", () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle("window:isMaximized", () => mainWindow?.isMaximized() ?? false);
  ipcMain.handle("window:close", () => {
    // 标题栏关闭按钮 = 最小化到托盘(与系统托盘行为一致)
    mainWindow?.hide();
  });
}

app.on("window-all-closed", () => {
  // 关闭所有窗口时不退出(因为托盘还在),macOS 行为类似
  // 但如果用户是真正退出(quitting),则走 before-quit 流程
});

let hubStopping = false;
app.on("before-quit", async (event) => {
  // 已经在停止中或已停止,放行退出
  if (hubStopping || !isHubRunning()) {
    return;
  }
  // 首次进入:阻止退出,异步 stop Hub 后再 quit
  hubStopping = true;
  markQuitting();
  event.preventDefault();
  try {
    await stopHubBridge();
  } catch (err) {
    console.error("[moereview-desktop] Hub stop failed:", err);
  }
  destroyTray();
  app.quit(); // 再次触发 before-quit,但此时 hubStopping=true 直接放行
});
