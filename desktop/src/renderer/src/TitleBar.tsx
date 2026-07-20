// desktop/src/renderer/src/TitleBar.tsx
/**
 * 自定义标题栏(frameless)
 * 简约 + 实用 + 萌:圆润按钮、柔和 hover、🐾 小爪印 logo
 * 整栏可拖拽(-webkit-app-region: drag),按钮区设为 no-drag
 */
import { useEffect, useState } from "react";

export function TitleBar(): JSX.Element {
  const [maximized, setMaximized] = useState(false);
  const api = window.moereviewDesktop;

  useEffect(() => {
    // 初始查询一次当前状态
    void api.windowControls.isMaximized().then(setMaximized);
    // 监听主进程的 maximize/unmaximize 通知
    const off = api.windowControls.onMaximizeChange(setMaximized);
    return off;
  }, [api]);

  async function handleMinimize(): Promise<void> {
    await api.windowControls.minimize();
  }

  async function handleToggleMaximize(): Promise<void> {
    const next = await api.windowControls.toggleMaximize();
    setMaximized(next);
  }

  async function handleClose(): Promise<void> {
    await api.windowControls.close();
  }

  return (
    <div className="mr-titlebar">
      <div className="mr-titlebar-title">
        <span className="mr-titlebar-logo">🐾</span>
        <span className="mr-titlebar-name">MoeReview</span>
      </div>
      <div className="mr-titlebar-controls">
        <button
          type="button"
          className="mr-titlebar-btn"
          title="最小化"
          onClick={() => void handleMinimize()}
        >
          {/* 最小化:横线 */}
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <rect x="2" y="5.5" width="8" height="1" rx="0.5" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          className="mr-titlebar-btn"
          title={maximized ? "还原" : "最大化"}
          onClick={() => void handleToggleMaximize()}
        >
          {maximized ? (
            /* 还原:两层方块 */
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
              <rect x="3.5" y="2" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1" fill="none" />
              <rect x="2" y="3.5" width="6" height="6" rx="1" fill="currentColor" />
            </svg>
          ) : (
            /* 最大化:单方块 */
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
              <rect x="2" y="2" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1" fill="none" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="mr-titlebar-btn mr-titlebar-close"
          title="关闭"
          onClick={() => void handleClose()}
        >
          {/* 关闭:X */}
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
