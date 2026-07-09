/**
 * 主内容区:根据 currentView 渲染对应视图。
 */

import { useExamForgeStore } from "../store";
import type { ClientEvent } from "../types";
import { CardView } from "./CardView";
import { EmptyView } from "./EmptyView";
import { PageFallbackView } from "./PageFallbackView";
import { PageNavigator } from "./PageNavigator";
import { QuizView } from "./QuizView";
import { ResultView } from "./ResultView";

interface MainContentProps {
  /** 发送事件到后端的回调(透传给 QuizView) */
  sendEvent: (event: ClientEvent) => void;
}

export function MainContent({ sendEvent }: MainContentProps) {
  const view = useExamForgeStore((s) => s.currentView);

  return (
    <main className="main-content">
      <PageNavigator sendEvent={sendEvent} />
      {view === "empty" && <EmptyView />}
      {view === "card" && <CardView />}
      {view === "quiz" && <QuizView sendEvent={sendEvent} />}
      {view === "result" && <ResultView />}
      {(view === "system" || view === "mixed") && <PageFallbackView />}
    </main>
  );
}
