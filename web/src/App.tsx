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
import { useExamForge } from "./hooks/useExamForge";
import { useGlobalHotkeys } from "./hooks/useGlobalHotkeys";
import { useTheme } from "./hooks/useTheme";
import { useExamForgeStore } from "./store";

function App() {
  // 建立并维护 WebSocket 连接,取出发送方法
  const { sendEvent } = useExamForge();
  // 初始化主题(浅色/深色/跟随系统)
  useTheme();
  // 注册全局快捷键,并取回帮助面板可见性
  const { showHelp, setShowHelp } = useGlobalHotkeys();
  const focusMode = useExamForgeStore((s) => s.focusMode);

  return (
    <div className={`app${focusMode ? " focus-mode" : ""}`}>
      <TopBar />
      <div className="app-body">
        <Sidebar sendEvent={sendEvent} />
        <div className="app-main">
          <ProgressBar />
          <MainContent sendEvent={sendEvent} />
          <InputBar sendEvent={sendEvent} />
        </div>
      </div>
      <ChoiceModal sendEvent={sendEvent} />
      <HotkeysHelp open={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  );
}

export default App;
