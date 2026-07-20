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
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  return true;
}
