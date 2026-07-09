/**
 * 结果视图:展示 show_result 推送的结果。
 * - 顶部汇总卡片:正确率、用时、Agent 反馈
 * - 逐题列表:题号、对(✓)/错(✗)、用户答案、正确答案、解析、编程题运行结果
 */
import type { CSSProperties } from "react";
import { useExamForgeStore } from "../store";
import type { ResultItem, ResultSummary } from "../types";
import { formatAnswer } from "../utils/judge";

/** 把秒数格式化为"X分Y秒" */
function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 秒";
  if (seconds < 60) return `${seconds} 秒`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} 分` : `${m} 分 ${s} 秒`;
}

export function ResultView() {
  const result = useExamForgeStore((s) => s.result);
  const quiz = useExamForgeStore((s) => s.quiz);

  if (!result) return null;

  const summary: ResultSummary = result.summary ?? { accuracy: 0, time_spent: 0 };
  const results: ResultItem[] = result.results ?? [];

  // 用 quiz 中的题干 + 正确答案补充展示
  const qMap = new Map((quiz?.questions ?? []).map((q) => [q.id, q]));
  const accuracyPct = Math.round((summary.accuracy ?? 0) * 100);

  return (
    <div className="result-view">
      <section className="result-summary">
        <div className="result-accuracy">
          <span className="result-accuracy-num">{accuracyPct}%</span>
          <span className="result-accuracy-label">正确率</span>
        </div>
        <div className="result-meta">
          <div className="result-meta-item">
            <span className="result-meta-label">用时</span>
            <span className="result-meta-value">{formatTime(summary.time_spent ?? 0)}</span>
          </div>
          {summary.feedback && (
            <div className="result-meta-item result-feedback">
              <span className="result-meta-label">Agent 反馈</span>
              <span className="result-meta-value">{summary.feedback}</span>
            </div>
          )}
        </div>
      </section>

      <section className="result-list">
        <h3 className="result-list-title">逐题结果</h3>
        {results.length === 0 && <p className="result-empty">暂无逐题结果</p>}
        {results.map((r, i) => {
          const q = qMap.get(r.id);
          return (
            <div
              className={`result-item ${r.correct ? "ok" : "fail"}`}
              key={r.id}
              style={{ "--i": i } as CSSProperties}
            >
              <div className="result-item-head">
                <span className="result-no">第 {i + 1} 题</span>
                <span className={`result-mark ${r.correct ? "ok" : "fail"}`}>
                  {r.correct ? "✓ 正确" : "✗ 错误"}
                </span>
              </div>
              {q && <p className="result-q-text">{q.question}</p>}
              {r.user_answer !== undefined && r.user_answer !== "" && (
                <div className="result-row">
                  <span className="result-row-label">你的答案</span>
                  <code className="result-row-value">{String(r.user_answer)}</code>
                </div>
              )}
              {q && q.answer !== undefined && q.answer !== null && (
                <div className="result-row">
                  <span className="result-row-label">正确答案</span>
                  <code className="result-row-value">
                    {formatAnswer(q.type, q.answer, q.options)}
                  </code>
                </div>
              )}
              {r.explanation && (
                <div className="result-explain">
                  <span className="result-explain-label">解析</span>
                  <span className="result-explain-text">{r.explanation}</span>
                </div>
              )}
              {r.code_output && (
                <div className="result-code-output-wrap">
                  <span className="result-row-label">运行结果</span>
                  <pre className="result-code-output">{r.code_output}</pre>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
