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
