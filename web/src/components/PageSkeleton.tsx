/**
 * PageSkeleton:Agent 生成 page 期间的占位骨架屏。
 * 当 progress 有值且当前没有 page 内容时显示,给用户即时视觉反馈。
 */

import { useExamForgeStore } from "../store";

export function PageSkeleton() {
  const progress = useExamForgeStore((s) => s.progress);
  const label = progress?.label ?? "正在生成内容...";

  return (
    <div className="page-skeleton" role="status" aria-live="polite">
      <div className="page-skeleton-label">{label}</div>
      <div className="page-skeleton-title" />
      <div className="page-skeleton-line" />
      <div className="page-skeleton-line" />
      <div className="page-skeleton-line short" />
      <div className="page-skeleton-gap" />
      <div className="page-skeleton-subtitle" />
      <div className="page-skeleton-line" />
      <div className="page-skeleton-line" />
      <div className="page-skeleton-line short" />
    </div>
  );
}
