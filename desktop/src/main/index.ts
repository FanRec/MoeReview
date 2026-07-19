// desktop/src/main/index.ts
import { app, BrowserWindow, Menu } from "electron";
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

  // 去掉 Electron 默认菜单栏(File/Edit/View/Window/Help),桌面端不需要
  Menu.setApplicationMenu(null);

  registerConfigIpc();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: "#f6f8fb",
    title: "MoeReview",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/index.mjs"),
      contextIsolation: true,
      sandbox: false,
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
