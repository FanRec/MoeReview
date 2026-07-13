/**
 * ExamForge 根组件。
 * 组合顶部栏、侧边栏、进度条、主内容区、输入栏,并在挂载时建立 WebSocket 连接。
 * 布局:TopBar 在顶部,下方左侧 Sidebar + 右侧(ProgressBar / MainContent / InputBar)。
 * 在此初始化主题、注册全局快捷键,并根据 focusMode 切换布局。
 */

import { ChoiceModal } from "./components/ChoiceModal";
import { HotkeysHelp } from "./components/HotkeysHelp";
import { InputBar } from "./components/InputBar";
import { MainContent } from "./components/MainContent";
import { ProgressBar } from "./components/ProgressBar";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ThemeSettingsDrawer } from "./components/theme/ThemeSettingsDrawer";
import { useExamForge } from "./hooks/useExamForge";
import { useGlobalHotkeys } from "./hooks/useGlobalHotkeys";
import { useFocusModeFullscreen } from "./hooks/useFocusModeFullscreen";
import { useTheme } from "./hooks/useTheme";
import { useExamForgeStore } from "./store";
import { useWorkspaceStore } from "./workspaceStore";
import type { CSSProperties } from "react";
import { useState } from "react";
import { Toaster } from "sonner";

function App() {
  // 建立并维护 WebSocket 连接,取出发送方法
  const { sendEvent } = useExamForge();
  // 初始化主题(浅色/深色/跟随系统)
  useTheme();
  useFocusModeFullscreen();
  // 注册全局快捷键,并取回帮助面板可见性
  const { showHelp, setShowHelp } = useGlobalHotkeys();
  const focusMode = useExamForgeStore((s) => s.focusMode);
  const qaOpen = useWorkspaceStore((s) => s.qaOpen);
  const qaWidth = useWorkspaceStore((s) => s.qaWidth);
  const [themeSettingsOpen, setThemeSettingsOpen] = useState(false);

  return <>
    <div
      id="moereview-app"
      className={`app${focusMode ? " focus-mode" : ""}${qaOpen ? " qa-open" : ""}`}
      data-theme-region="app"
      data-custom-theme-root="active"
      style={{ "--context-width": `${qaWidth}px` } as CSSProperties}
    >
      <Sidebar sendEvent={sendEvent} />
      <div className="app-main">
        <TopBar sendEvent={sendEvent} onOpenThemeSettings={() => setThemeSettingsOpen(true)} />
        <ProgressBar />
        <MainContent sendEvent={sendEvent} />
        <InputBar sendEvent={sendEvent} />
      </div>
      <ChoiceModal sendEvent={sendEvent} />
      <HotkeysHelp open={showHelp} onClose={() => setShowHelp(false)} />
      <Toaster position="top-center" richColors />
    </div>
    <ThemeSettingsDrawer open={themeSettingsOpen} onClose={() => setThemeSettingsOpen(false)} />
  </>;
}

export default App;
