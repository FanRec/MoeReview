import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ListTree, Radio, X } from "lucide-react";
import { useExamForgeStore } from "../store";
import type { ClientEvent } from "../types";

interface PageNavigatorProps {
  sendEvent: (event: ClientEvent) => void;
}

const KIND_LABELS: Record<string, string> = {
  card: "讲解",
  quiz: "练习",
  result: "反馈",
  system: "阶段",
  mixed: "综合",
};

export function PageNavigator({ sendEvent }: PageNavigatorProps) {
  const pages = useExamForgeStore((s) => s.pages);
  const currentPageIndex = useExamForgeStore((s) => s.currentPageIndex);
  const goToPage = useExamForgeStore((s) => s.goToPage);
  const [open, setOpen] = useState(false);
  const current = pages[currentPageIndex] ?? null;
  const orderedPages = useMemo(() => pages.slice().sort((a, b) => a.index - b.index), [pages]);

  if (!current || pages.length === 0) return null;

  const navigate = (index: number) => {
    const target = pages[index];
    if (!target) return;
    goToPage(index);
    setOpen(false);
    sendEvent({
      event: "activity_log",
      activity: "page_navigate",
      pageId: target.id,
      payload: { index: target.index, title: target.title },
    });
  };

  const canPrev = currentPageIndex > 0;
  const canNext = currentPageIndex < pages.length - 1;
  const progress = ((currentPageIndex + 1) / pages.length) * 100;

  return (
    <>
      <div className="learning-trail">
        <button type="button" className="trail-index" onClick={() => setOpen(true)} aria-label="打开学习轨迹" title="学习轨迹">
          <ListTree size={16} />
          <span>{currentPageIndex + 1}</span>
          <i>/</i>
          <span>{pages.length}</span>
        </button>
        <div className="trail-progress" aria-hidden="true">
          <span style={{ height: `${progress}%` }} />
        </div>
        <div className="trail-copy">
          <span>{KIND_LABELS[current.kind] ?? "学习"}</span>
          <strong>{current.title}</strong>
        </div>
        <div className="trail-actions">
          <button type="button" onClick={() => navigate(currentPageIndex - 1)} disabled={!canPrev} aria-label="上一学习页" title="上一学习页">
            <ArrowLeft size={17} />
          </button>
          <button type="button" onClick={() => navigate(currentPageIndex + 1)} disabled={!canNext} aria-label="下一学习页" title="下一学习页">
            <ArrowRight size={17} />
          </button>
        </div>
      </div>

      {open && (
        <div className="trail-overlay" role="presentation" onClick={() => setOpen(false)}>
          <section className="trail-drawer" role="dialog" aria-modal="true" aria-label="学习轨迹" onClick={(event) => event.stopPropagation()}>
            <header className="trail-drawer-head">
              <div>
                <span>学习轨迹</span>
                <h2>沿着思路继续</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="关闭学习轨迹"><X size={18} /></button>
            </header>
            <div className="trail-list">
              {orderedPages.map((page) => {
                const active = page.index === currentPageIndex;
                return (
                  <button type="button" key={page.id} className={`trail-item${active ? " active" : ""}`} onClick={() => navigate(page.index)}>
                    <span className="trail-node">{active ? <Radio size={14} /> : page.index + 1}</span>
                    <span className="trail-item-copy">
                      <small>{KIND_LABELS[page.kind] ?? page.kind}</small>
                      <strong>{page.title}</strong>
                      {page.summary && <span>{page.summary}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
