import { useMemo, useState } from "react";
import { useExamForgeStore } from "../store";
import type { ClientEvent } from "../types";

interface PageNavigatorProps {
  sendEvent: (event: ClientEvent) => void;
}

export function PageNavigator({ sendEvent }: PageNavigatorProps) {
  const pages = useExamForgeStore((s) => s.pages);
  const currentPageIndex = useExamForgeStore((s) => s.currentPageIndex);
  const goToPage = useExamForgeStore((s) => s.goToPage);
  const prevPage = useExamForgeStore((s) => s.prevPage);
  const nextPage = useExamForgeStore((s) => s.nextPage);
  const [open, setOpen] = useState(false);

  const current = pages[currentPageIndex] ?? null;
  const canPrev = currentPageIndex > 0;
  const canNext = currentPageIndex >= 0 && currentPageIndex < pages.length - 1;

  const orderedPages = useMemo(() => pages.slice().sort((a, b) => a.index - b.index), [pages]);

  const logNav = (targetIndex: number) => {
    const target = pages[targetIndex];
    if (!target) return;
    sendEvent({
      event: "activity_log",
      activity: "page_navigate",
      pageId: target.id,
      payload: { index: target.index, title: target.title },
    });
  };

  const jump = (index: number) => {
    goToPage(index);
    logNav(index);
    setOpen(false);
  };

  if (!current || pages.length === 0) return null;

  return (
    <>
      <div className="page-top-strip">
        <button type="button" className="page-index-btn" onClick={() => setOpen((v) => !v)}>
          {currentPageIndex + 1} / {pages.length}
        </button>
        <div className="page-current-meta">
          <span className="page-current-title">{current.title}</span>
          <span className="page-current-summary">{current.summary}</span>
        </div>
        <button type="button" className="page-latest-btn" onClick={() => jump(pages.length - 1)}>
          最新
        </button>
      </div>

      {open && (
        <div className="page-drawer">
          <div className="page-drawer-head">
            <span>分页</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="关闭分页列表">
              ×
            </button>
          </div>
          <div className="page-list">
            {orderedPages.map((page) => (
              <button
                type="button"
                key={page.id}
                className={`page-list-item${page.index === currentPageIndex ? " active" : ""}`}
                onClick={() => jump(page.index)}
              >
                <span className="page-list-no">{page.index + 1}</span>
                <span className="page-list-main">
                  <span className="page-list-title">{page.title}</span>
                  <span className="page-list-summary">{page.summary}</span>
                </span>
                <span className={`page-kind page-kind-${page.kind}`}>{page.kind}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        className="page-float page-float-prev"
        onClick={() => {
          prevPage();
          logNav(currentPageIndex - 1);
        }}
        disabled={!canPrev}
        aria-label="上一页"
      >
        ‹
      </button>
      <button
        type="button"
        className="page-float page-float-next"
        onClick={() => {
          nextPage();
          logNav(currentPageIndex + 1);
        }}
        disabled={!canNext}
        aria-label="下一页"
      >
        ›
      </button>
    </>
  );
}
