// desktop/src/main/tray.ts
/**
 * 系统托盘模块:关闭窗口最小化到托盘,右键菜单(显示/退出),
 * 单击托盘图标恢复窗口。Hub 后台运行不中断。
 */
import { app, Tray, Menu, nativeImage, type BrowserWindow } from "electron";
import { join } from "node:path";
import { existsSync } from "node:fs";

let tray: Tray | null = null;
let quitting = false;

/** 标记用户已确认退出(托盘菜单"退出"或 app.before-quit),close 事件不再最小化 */
export function markQuitting(): void {
  quitting = true;
}

export function isQuitting(): boolean {
  return quitting;
}

function resolveTrayIcon(): Electron.NativeImage {
  // 优先打包后的 resourcesPath,开发态回退到 build/
  const packaged = join(process.resourcesPath, "tray-icon.png");
  const dev = app.isPackaged
    ? packaged
    : join(app.getAppPath(), "build", "tray-icon.png");
  const fallback = app.isPackaged ? packaged : dev;

  if (existsSync(fallback)) {
    return nativeImage.createFromPath(fallback).resize({ width: 16, height: 16 });
  }
  // 兜底:空图标(避免抛错,但托盘会显示空白)
  return nativeImage.createEmpty();
}

export function createTray(getMainWindow: () => BrowserWindow | null): Tray {
  if (tray) return tray;

  const icon = resolveTrayIcon();
  tray = new Tray(icon);
  tray.setToolTip("MoeReview");

  rebuildMenu(getMainWindow);

  // 单击托盘图标:恢复窗口
  tray.on("click", () => {
    const win = getMainWindow();
    if (!win) return;
    if (win.isVisible() && !win.isFocused()) {
      win.focus();
    } else if (win.isVisible()) {
      win.hide();
    } else {
      win.show();
      win.focus();
    }
  });

  return tray;
}

export function rebuildMenu(getMainWindow: () => BrowserWindow | null): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: "显示 MoeReview",
      click: () => {
        const win = getMainWindow();
        if (win) {
          win.show();
          win.focus();
        }
      },
    },
    { type: "separator" },
    {
      label: "退出",
      click: () => {
        // 标记为真正退出,避免 close 事件又最小化
        markQuitting();
        app.quit();
      },
    },
  ]);
  tray!.setContextMenu(menu);
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}
