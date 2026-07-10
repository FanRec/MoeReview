/**
 * 主内容区:根据 currentView 渲染对应视图。
 */

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useExamForgeStore } from "../store";
import { AnimatePresence, motion } from "motion/react";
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

interface SelectionState {
  text: string;
  x: number;
  y: number;
}

function SelectionTools({ sendEvent }: MainContentProps) {
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [copied, setCopied] = useState(false);

  const clear = useCallback(() => {
    setSelection(null);
    setCopied(false);
  }, []);

  useEffect(() => {
    const update = () => {
      const activeSelection = window.getSelection();
      const text = activeSelection?.toString().trim() ?? "";
      if (!activeSelection || !text || activeSelection.rangeCount === 0) {
        clear();
        return;
      }

      const anchor = activeSelection.anchorNode?.parentElement;
      if (!anchor?.closest(".document-body")) {
        clear();
        return;
      }

      const rect = activeSelection.getRangeAt(0).getBoundingClientRect();
      if (!rect.width && !rect.height) {
        clear();
        return;
      }

      setSelection({
        text,
        x: Math.min(window.innerWidth - 92, Math.max(92, rect.left + rect.width / 2)),
        y: Math.max(58, rect.top - 12),
      });
    };

    document.addEventListener("mouseup", update);
    document.addEventListener("keyup", update);
    window.addEventListener("scroll", clear, true);
    return () => {
      document.removeEventListener("mouseup", update);
      document.removeEventListener("keyup", update);
      window.removeEventListener("scroll", clear, true);
    };
  }, [clear]);

  if (!selection) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(selection.text);
      setCopied(true);
      window.setTimeout(clear, 700);
    } catch (error) {
      console.error("复制选中文本失败", error);
      toast.error("复制失败");
    }
  };

  const ask = () => {
    sendEvent({ event: "message", text: `请解释这段内容：\n\n${selection.text}` });
    toast.success("已针对选中内容提问");
    clear();
  };

  return (
    <div className="selection-tools" style={{ left: selection.x, top: selection.y }} onMouseDown={(event) => event.preventDefault()}>
      <button type="button" onClick={copy} aria-label="复制选中内容" title="复制选中内容">
        {copied ? <Check size={15} /> : <Copy size={15} />}
      </button>
      <button type="button" onClick={ask} aria-label="针对选中内容提问" title="针对选中内容提问">
        <MessageCircle size={15} />
      </button>
    </div>
  );
}

export function MainContent({ sendEvent }: MainContentProps) {
  const view = useExamForgeStore((s) => s.currentView);
  const currentPageIndex = useExamForgeStore((s) => s.currentPageIndex);

  return (
    <main className="main-content">
      {view !== "empty" && <PageNavigator sendEvent={sendEvent} />}
      <div className="learning-canvas">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            className="view-stage"
            key={`${currentPageIndex}-${view}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            {view === "empty" && <EmptyView />}
            {view === "card" && <CardView />}
            {view === "quiz" && <QuizView sendEvent={sendEvent} />}
            {view === "result" && <ResultView />}
            {(view === "system" || view === "mixed") && <PageFallbackView />}
          </motion.div>
        </AnimatePresence>
      </div>
      <SelectionTools sendEvent={sendEvent} />
    </main>
  );
}
