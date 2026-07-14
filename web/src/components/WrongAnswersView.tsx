import type { CSSProperties } from "react";
import { useExamForgeStore } from "../store";
import type { ClientEvent, Quiz, WrongAnswer } from "../types";

interface WrongAnswersViewProps {
  sendEvent: (event: ClientEvent) => void;
}

function stringify(value: unknown): string {
  if (value === undefined || value === null || value === "") return "未作答";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function truncate(text: string, max = 60): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}...`;
}

function formatTime(ts: number): string {
  const date = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function WrongAnswersView({ sendEvent }: WrongAnswersViewProps) {
  const wrongAnswers = useExamForgeStore((s) => s.wrongAnswers);
  const removeWrongAnswer = useExamForgeStore((s) => s.removeWrongAnswer);
  const pages = useExamForgeStore((s) => s.pages);
  const goToPage = useExamForgeStore((s) => s.goToPage);
  const goToQuestion = useExamForgeStore((s) => s.goToQuestion);
  const retryQuestion = useExamForgeStore((s) => s.retryQuestion);
  const activeWrongAnswers = wrongAnswers
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !item.resolvedAt);

  const redoWrongAnswer = (item: WrongAnswer) => {
    const pageIndex = pages.findIndex((page) => {
      if (page.kind !== "quiz") return false;
      const quiz = page.content as Partial<Quiz>;
      if (item.quizId && (page.id === item.quizId || quiz.id === item.quizId)) return true;
      return Boolean(item.questionId && quiz.questions?.some((question) => question.id === item.questionId));
    });

    if (pageIndex < 0) {
      sendEvent({ event: "review_request", data: [item.questionId ?? item.question] });
      return;
    }

    const quiz = pages[pageIndex].content as Partial<Quiz>;
    const questionIndex = quiz.questions?.findIndex((question) =>
      item.questionId ? question.id === item.questionId : question.question === item.question,
    ) ?? -1;
    goToPage(pageIndex);
    if (questionIndex >= 0) {
      const questionId = quiz.questions?.[questionIndex]?.id;
      if (questionId) retryQuestion(questionId);
      requestAnimationFrame(() => goToQuestion(questionIndex));
    }
  };

  const wrongCount = activeWrongAnswers.filter(({ item }) => item.reason === "wrong").length;
  const skipCount = activeWrongAnswers.filter(({ item }) => item.reason === "skip").length;

  if (activeWrongAnswers.length === 0) {
    return (
      <div className="wrong-empty">
        <p className="wrong-empty-hint">还没有错题。</p>
      </div>
    );
  }

  return (
    <div className="wrong-view">
      <div className="wrong-stats">
        <div className="wrong-stat-item">
          <span className="wrong-stat-num">{activeWrongAnswers.length}</span>
          <span className="wrong-stat-label">总错题</span>
        </div>
        <div className="wrong-stat-item">
          <span className="wrong-stat-num wrong-stat-wrong">{wrongCount}</span>
          <span className="wrong-stat-label">做错</span>
        </div>
        <div className="wrong-stat-item">
          <span className="wrong-stat-num wrong-stat-skip">{skipCount}</span>
          <span className="wrong-stat-label">不会</span>
        </div>
      </div>

      <ul className="wrong-list">
        {activeWrongAnswers.map(({ item, index }, displayIndex) => (
          <li
            className={`wrong-item ${item.reason === "skip" ? "skip" : "wrong"}`}
            key={item.key ?? `${item.timestamp}-${index}`}
            style={{ "--i": displayIndex } as CSSProperties}
          >
            <div className="wrong-item-head">
              <span className="wrong-item-question" title={item.question}>
                {truncate(item.question)}
              </span>
              <span className={`wrong-item-reason ${item.reason}`}>
                {item.reason === "skip" ? "不会" : "做错"}
              </span>
            </div>
            <div className="wrong-item-body">
              <div className="wrong-item-row">
                <span className="wrong-item-row-label">你的答案</span>
                <code className="wrong-item-row-value">{stringify(item.userAnswer)}</code>
              </div>
              <div className="wrong-item-row">
                <span className="wrong-item-row-label">正确答案</span>
                <code className="wrong-item-row-value">{stringify(item.correctAnswer)}</code>
              </div>
              {item.explanation && (
                <div className="wrong-item-row">
                  <span className="wrong-item-row-label">解析</span>
                  <span className="wrong-item-row-value">{item.explanation}</span>
                </div>
              )}
            </div>
            <div className="wrong-item-foot">
              <span className="wrong-item-time">
                {formatTime(item.lastWrongAt ?? item.timestamp)}
                {(item.wrongCount ?? 1) > 1 ? ` · ${item.wrongCount} 次` : ""}
              </span>
              <div className="wrong-item-actions">
                <button
                  type="button"
                  className="wrong-btn wrong-btn-redo"
                  onClick={() => redoWrongAnswer(item)}
                >
                  重做
                </button>
                <button
                  type="button"
                  className="wrong-btn wrong-btn-remove"
                  onClick={() => removeWrongAnswer(index)}
                >
                  移出
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
