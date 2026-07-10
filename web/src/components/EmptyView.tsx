/**
 * 空状态:等待 Agent 开始复习。
 */

import { BookOpen, LoaderCircle } from "lucide-react";
import { useExamForgeStore } from "../store";

export function EmptyView() {
  const connectionStatus = useExamForgeStore((s) => s.connectionStatus);
  const agentThinking = useExamForgeStore((s) => s.agentThinking);
  const sessionTitle = useExamForgeStore((s) => s.sessionTitle);
  const ready = connectionStatus === "connected";

  return (
    <div className="empty-view">
      <div className="empty-mark" aria-hidden="true">
        {agentThinking || !ready ? <LoaderCircle className="spin" /> : <BookOpen />}
      </div>
      <div className="empty-copy">
        <span className="empty-eyebrow">{ready ? "学习空间已就绪" : "正在连接学习空间"}</span>
        <h2>{sessionTitle}</h2>
        <p className="empty-hint">
          {agentThinking ? "正在为你整理内容" : "从下方开始今天的学习"}
        </p>
      </div>
    </div>
  );
}
