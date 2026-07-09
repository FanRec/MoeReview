/**
 * 卡片视图:展示标题 + Markdown 内容。
 */

import { useExamForgeStore } from "../store";
import { MarkdownRenderer } from "./MarkdownRenderer";

export function CardView() {
  const card = useExamForgeStore((s) => s.card);
  if (!card) return null;

  return (
    <article className="card">
      <h2 className="card-title">{card.title}</h2>
      <div className="card-content">
        <MarkdownRenderer content={card.content} />
      </div>
    </article>
  );
}
