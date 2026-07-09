/**
 * 空状态:等待 Agent 开始复习。
 */

export function EmptyView() {
  return (
    <div className="empty-view">
      <p className="empty-hint">等待 Agent 开始复习...</p>
    </div>
  );
}
