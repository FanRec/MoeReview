import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Quote, RotateCcw, Settings2, Star } from "lucide-react";
import { toast } from "sonner";
import { useExamForgeStore } from "../store";
import { useWorkspaceStore } from "../workspaceStore";
import type { ClientEvent, QuestionAttempt, QuestionGrade, QuizMode, QuizQuestion } from "../types";
import {
  choiceOptionId,
  formatAnswer,
  formatQuestionContext,
  isBlankAnswer,
  judgeChoiceWithOptions,
  judgeFill,
  normalizeChoiceOptions,
} from "../utils/judge";
import { ChoiceQuestion } from "./quiz/ChoiceQuestion";
import { CodeQuestion } from "./quiz/CodeQuestion";
import { FillQuestion } from "./quiz/FillQuestion";
import { ShortAnswerQuestion } from "./quiz/ShortAnswerQuestion";

interface QuizViewProps {
  sendEvent: (event: ClientEvent) => boolean | void;
}

type QuizDeliveryNotice = {
  tone: "saved" | "sent" | "warning" | "error";
  text: string;
};

const AUTO_ADVANCE_KEY = "moereview-quiz-auto-advance-objective";

function loadAutoAdvanceSetting(): boolean {
  try {
    return localStorage.getItem(AUTO_ADVANCE_KEY) === "1";
  } catch {
    return false;
  }
}

function saveAutoAdvanceSetting(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_ADVANCE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage failures; the in-memory setting still works for this page.
  }
}

function gradeIsIncorrect(grade?: QuestionGrade): boolean {
  return grade?.verdict === "wrong" || grade?.verdict === "skipped" || grade?.correct === false;
}

function gradeText(grade?: QuestionGrade): string {
  if (!grade) return "未判";
  if (grade.verdict === "skipped" || grade.status === "skipped") return "不会";
  if (grade.verdict === "partial") return "部分正确";
  if (gradeIsIncorrect(grade)) return "错误";
  if (grade.verdict === "correct" || grade.correct === true) return "正确";
  return "已答";
}

export function QuizView({ sendEvent }: QuizViewProps) {
  const quiz = useExamForgeStore((s) => s.quiz);
  const currentQuestionIndex = useExamForgeStore((s) => s.currentQuestionIndex);
  const userAnswers = useExamForgeStore((s) => s.userAnswers);
  const questionGrades = useExamForgeStore((s) => s.questionGrades);
  const questionAttempts = useExamForgeStore((s) => s.questionAttempts);
  const favorites = useExamForgeStore((s) => s.favorites);
  const connectionStatus = useExamForgeStore((s) => s.connectionStatus);
  const currentSessionId = useExamForgeStore((s) => s.currentSessionId);
  const currentSession = useExamForgeStore((s) => s.sessions.find((session) => session.id === s.currentSessionId));
  const nextQuestion = useExamForgeStore((s) => s.nextQuestion);
  const prevQuestion = useExamForgeStore((s) => s.prevQuestion);
  const goToQuestion = useExamForgeStore((s) => s.goToQuestion);
  const setUserAnswer = useExamForgeStore((s) => s.setUserAnswer);
  const setQuizMode = useExamForgeStore((s) => s.setQuizMode);
  const setQuestionGrade = useExamForgeStore((s) => s.setQuestionGrade);
  const retryQuestion = useExamForgeStore((s) => s.retryQuestion);
  const retryQuiz = useExamForgeStore((s) => s.retryQuiz);
  const addWrongAnswer = useExamForgeStore((s) => s.addWrongAnswer);
  const currentPage = useExamForgeStore((s) => s.pages[s.currentPageIndex] ?? null);
  const addQuote = useWorkspaceStore((s) => s.addQuote);
  const focusDock = useWorkspaceStore((s) => s.focusDock);

  const [peeking, setPeeking] = useState(false);
  const [peekIds, setPeekIds] = useState<Record<string, boolean>>({});
  const [showOptionExplanations, setShowOptionExplanations] = useState(false);
  const [autoAdvanceObjective, setAutoAdvanceObjective] = useState(loadAutoAdvanceSetting);
  const [deliveryNotice, setDeliveryNotice] = useState<QuizDeliveryNotice | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  const questions = useMemo(() => quiz?.questions ?? [], [quiz?.questions]);
  const currentQ = questions[currentQuestionIndex];
  const currentGrade = currentQ ? questionGrades[currentQ.id] : undefined;
  const currentAttempts = currentQ ? questionAttempts[currentQ.id] ?? [] : [];
  const isLast = currentQuestionIndex >= questions.length - 1;
  const agentStatus = currentSession?.agentConnection?.status ?? "offline";
  const agentCanReceive = ["idle", "waiting", "working"].includes(agentStatus);
  const quizId = quiz?.id ?? currentPage?.id ?? "active-quiz";

  useEffect(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setPeeking(false);
    setDeliveryNotice(null);
    setJumpOpen(false);
  }, [currentQuestionIndex, quiz]);

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current !== null) window.clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  const hasAnyAnswer = useMemo(
    () => questions.some((question) => !isBlankAnswer(userAnswers[question.id])),
    [questions, userAnswers],
  );

  const hasUnansweredQuestions = useCallback(
    () => questions.some((question) => isBlankAnswer(userAnswers[question.id])),
    [questions, userAnswers],
  );

  const addQuestionWrongAnswer = useCallback(
    (q: QuizQuestion, reason: "wrong" | "skip", userAnswer: unknown, explanation?: string) => {
      addWrongAnswer({
        key: `${quizId}:${q.id}`,
        quizId,
        questionId: q.id,
        question: q.question,
        userAnswer,
        correctAnswer: q.answer,
        explanation: explanation ?? formatAnswer(q.type, q.answer, q.options),
        timestamp: Date.now(),
        reason,
      });
    },
    [addWrongAnswer, quizId],
  );

  const saveGrade = useCallback(
    (q: QuizQuestion, grade: Omit<QuestionGrade, "questionId" | "gradedAt">) => {
      const nextGrade: QuestionGrade = {
        questionId: q.id,
        gradedAt: Date.now(),
        ...grade,
      };
      setQuestionGrade(nextGrade);
      if (grade.verdict === "wrong" || grade.verdict === "skipped" || grade.correct === false) {
        addQuestionWrongAnswer(
          q,
          grade.verdict === "skipped" ? "skip" : "wrong",
          grade.userAnswer,
          grade.explanation,
        );
      }
    },
    [addQuestionWrongAnswer, setQuestionGrade],
  );

  const finishAll = useCallback((): boolean => {
    if (connectionStatus !== "connected") {
      const text = "提交失败：Hub 未连接。请等顶部状态恢复后再提交。";
      setDeliveryNotice({ tone: "error", text });
      toast.error(text);
      return false;
    }

    if (!currentSessionId) {
      const text = "提交失败：当前没有绑定会话。请先选择或接管一个会话。";
      setDeliveryNotice({ tone: "error", text });
      toast.error(text);
      return false;
    }

    if (hasUnansweredQuestions()) {
      const confirmed = window.confirm("还有未作答题目。继续提交会把空题按跳过处理，确定提交吗？");
      if (!confirmed) return false;
    }

    const sent = sendEvent({ event: "quiz_answer", data: userAnswers });
    if (sent === false) {
      const text = "提交失败：Hub 连接已断开，答案没有发出。请等恢复连接后再提交。";
      setDeliveryNotice({ tone: "error", text });
      toast.error(text);
      return false;
    }

    if (!agentCanReceive) {
      const text = "答案已送达 Hub，但当前会话没有在线 Agent。需要回 Agent 侧唤醒或重新接管后处理。";
      setDeliveryNotice({ tone: "warning", text });
      toast.warning(text);
      return true;
    }

    const text = agentStatus === "working"
      ? "答案已送达 Hub。Agent 正在处理；如果本轮没有读取，会在下一轮继续可见。"
      : "答案已送达 Hub，等待 Agent 处理。";
    setDeliveryNotice({ tone: "sent", text });
    toast.success(text);
    return true;
  }, [agentCanReceive, agentStatus, connectionStatus, currentSessionId, hasUnansweredQuestions, sendEvent, userAnswers]);

  const goToNext = useCallback(() => {
    if (isLast) {
      finishAll();
      return;
    }
    setDeliveryNotice({ tone: "saved", text: "本题答案已保存，完成全部题目后会统一提交给 Agent。" });
    nextQuestion();
  }, [finishAll, isLast, nextQuestion]);

  const goToPrev = () => {
    if (currentQuestionIndex > 0) prevQuestion();
  };

  const jumpToQuestion = (index: number) => {
    goToQuestion(index);
    setJumpOpen(false);
  };

  const questionJumpClassName = (question: QuizQuestion, index: number): string => {
    const grade = questionGrades[question.id];
    const answered = !isBlankAnswer(userAnswers[question.id]);
    const classes = ["quiz-jump-item"];
    if (index === currentQuestionIndex) classes.push("current");
    if (grade?.verdict === "correct" || grade?.correct === true) classes.push("correct");
    else if (gradeIsIncorrect(grade)) classes.push("wrong");
    else if (grade || answered) classes.push("answered");
    return classes.join(" ");
  };

  const questionJumpLabel = (question: QuizQuestion): string => {
    const grade = questionGrades[question.id];
    if (grade?.verdict === "correct" || grade?.correct === true) return "正确";
    if (grade?.verdict === "skipped" || grade?.status === "skipped") return "不会";
    if (gradeIsIncorrect(grade)) return "错误";
    if (grade || !isBlankAnswer(userAnswers[question.id])) return "已答";
    return "未答";
  };

  const scheduleAutoAdvanceAfterGrade = useCallback(() => {
    if (!autoAdvanceObjective) return;
    if (autoAdvanceTimerRef.current !== null) window.clearTimeout(autoAdvanceTimerRef.current);
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      if (isLast) {
        finishAll();
        return;
      }
      setDeliveryNotice({ tone: "saved", text: "已自动进入下一题。" });
      nextQuestion();
    }, 1200);
  }, [autoAdvanceObjective, finishAll, isLast, nextQuestion]);

  const submitCurrent = useCallback(() => {
    if (!currentQ) return;

    const userAnswer = userAnswers[currentQ.id];
    if (isBlankAnswer(userAnswer)) {
      const confirmed = window.confirm("这题还没有作答。要标记为“我不会”并查看解析吗？");
      if (!confirmed) return;
      saveGrade(currentQ, {
        status: "skipped",
        verdict: "skipped",
        correct: false,
        userAnswer,
        correctAnswer: currentQ.answer,
        explanation: currentQ.explanation ?? formatAnswer(currentQ.type, currentQ.answer, currentQ.options),
      });
      setPeeking(true);
      return;
    }

    if (currentQ.type === "choice") {
      const correct = judgeChoiceWithOptions(userAnswer, currentQ.answer, currentQ.options);
      saveGrade(currentQ, {
        status: "graded",
        verdict: correct ? "correct" : "wrong",
        correct,
        score: correct ? 1 : 0,
        maxScore: 1,
        userAnswer,
        correctAnswer: currentQ.answer,
        explanation: currentQ.explanation,
      });
      setDeliveryNotice({
        tone: "saved",
        text: isLast ? "本题已判定。点击完成后会把整套答案提交给 Agent。" : "本题已判定并保存。",
      });
      scheduleAutoAdvanceAfterGrade();
      return;
    }

    if (currentQ.type === "fill") {
      const correct = judgeFill(userAnswer, currentQ.answer, currentQ.blanks);
      saveGrade(currentQ, {
        status: "graded",
        verdict: correct ? "correct" : "wrong",
        correct,
        score: correct ? 1 : 0,
        maxScore: 1,
        userAnswer,
        correctAnswer: currentQ.answer,
        explanation: currentQ.explanation,
      });
      setDeliveryNotice({
        tone: "saved",
        text: isLast ? "本题已判定。点击完成后会把整套答案提交给 Agent。" : "本题已判定并保存。",
      });
      scheduleAutoAdvanceAfterGrade();
      return;
    }

    setQuestionGrade({
      questionId: currentQ.id,
      status: "answered",
      userAnswer,
      correctAnswer: currentQ.answer,
      gradedAt: Date.now(),
    });
    goToNext();
  }, [currentQ, goToNext, isLast, saveGrade, scheduleAutoAdvanceAfterGrade, setQuestionGrade, userAnswers]);

  const peekAnswer = useCallback(() => {
    setPeeking((value) => !value);
  }, []);

  const giveUp = () => {
    if (!currentQ) return;
    sendEvent({ event: "quiz_action", action: "give_up", id: currentQ.id });
    saveGrade(currentQ, {
      status: "skipped",
      verdict: "skipped",
      correct: false,
      userAnswer: userAnswers[currentQ.id],
      correctAnswer: currentQ.answer,
      explanation: currentQ.explanation ?? formatAnswer(currentQ.type, currentQ.answer, currentQ.options),
    });
    setPeeking(true);
  };

  const changeMode = (mode: QuizMode) => {
    if (!quiz || quiz.mode === mode) return;
    if (hasAnyAnswer) {
      const confirmed = window.confirm("切换答题模式会保留已填写答案，但当前题的反馈状态可能变化。确定切换吗？");
      if (!confirmed) return;
    }
    setQuizMode(mode);
  };

  const retryCurrentQuestion = () => {
    if (!currentQ) return;
    retryQuestion(currentQ.id);
    setPeeking(false);
    setDeliveryNotice({ tone: "saved", text: "本题已重置，可以重新作答。" });
  };

  const retryWholeQuiz = () => {
    const confirmed = window.confirm("重做整组会清空当前作答和判题标记，但保留提交历史。确定重做吗？");
    if (!confirmed) return;
    retryQuiz();
    setPeeking(false);
    setPeekIds({});
    setDeliveryNotice({ tone: "saved", text: "整组练习已重置，可以重新开始。" });
  };

  const toggleAutoAdvance = () => {
    setAutoAdvanceObjective((enabled) => {
      const next = !enabled;
      saveAutoAdvanceSetting(next);
      return next;
    });
  };

  const isFavorited = (id: string) => favorites.some((favorite) => favorite.id === id);

  const toggleFavoriteQuestion = (q: QuizQuestion) => {
    sendEvent({
      event: "toggle_favorite",
      question_id: q.id,
      question: q.question,
      answer: q.answer,
    });
  };

  const renderQuestionTools = (q: QuizQuestion) => (
    <div className="q-card-tools">
      <button
        type="button"
        className="q-quote-btn"
        onClick={() => {
          addQuote({ text: formatQuestionContext(q), pageId: currentPage?.id, pageTitle: currentPage?.title });
          focusDock();
        }}
        title="引用提问"
        aria-label="引用题目提问"
      >
        <Quote size={17} />
      </button>
      <button
        type="button"
        className={`q-fav-btn${isFavorited(q.id) ? " active" : ""}`}
        onClick={() => toggleFavoriteQuestion(q)}
        title={isFavorited(q.id) ? "取消收藏" : "收藏"}
        aria-label={isFavorited(q.id) ? "取消收藏" : "收藏"}
        aria-pressed={isFavorited(q.id)}
      >
        <Star size={18} fill={isFavorited(q.id) ? "currentColor" : "none"} />
      </button>
    </div>
  );

  const onKeyRef = useRef<(event: KeyboardEvent) => void>(() => {});
  onKeyRef.current = (event: KeyboardEvent) => {
    if (event.key === "Escape" && jumpOpen) {
      event.preventDefault();
      setJumpOpen(false);
      return;
    }

    if (!quiz || quiz.mode === "batch") return;

    const target = event.target as HTMLElement | null;
    const tag = target?.tagName;
    const inInput = tag === "INPUT";
    const inTextarea = tag === "TEXTAREA";

    if (inTextarea) {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        submitCurrent();
      }
      return;
    }

    if (inInput) {
      if (event.key === "Enter" && event.shiftKey) {
        event.preventDefault();
        peekAnswer();
      } else if (event.key === "Enter") {
        event.preventDefault();
        submitCurrent();
      }
      return;
    }

    if (currentQ?.type === "choice" && !currentGrade) {
      const options = normalizeChoiceOptions(currentQ.options);
      const digit = Number(event.key);
      if (!Number.isNaN(digit) && digit >= 1 && digit <= options.length) {
        setUserAnswer(currentQ.id, options[digit - 1]?.id ?? choiceOptionId(digit - 1));
        event.preventDefault();
        return;
      }

      if (event.key.length === 1) {
        const index = event.key.toLowerCase().charCodeAt(0) - "a".charCodeAt(0);
        if (index >= 0 && index < options.length) {
          setUserAnswer(currentQ.id, options[index]?.id ?? choiceOptionId(index));
          event.preventDefault();
          return;
        }
      }
    }

    if (event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      peekAnswer();
    } else if (event.key === "Enter" && !currentGrade) {
      event.preventDefault();
      submitCurrent();
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      goToNext();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      goToPrev();
    }
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => onKeyRef.current(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  if (!quiz || questions.length === 0 || !currentQ) return null;

  const renderQuestionBody = (q: QuizQuestion, disabled: boolean) => {
    const userAnswer = userAnswers[q.id];
    const grade = questionGrades[q.id];
    switch (q.type) {
      case "choice":
        return (
          <ChoiceQuestion
            question={q}
            selectedValue={userAnswer}
            correctAnswer={grade?.correctAnswer ?? q.answer}
            showResult={Boolean(grade && grade.status !== "answered")}
            showExplanations={showOptionExplanations || peeking || Boolean(peekIds[q.id])}
            onSelect={(optionId) => setUserAnswer(q.id, optionId)}
            disabled={disabled}
          />
        );
      case "fill":
        return (
          <FillQuestion
            question={q}
            value={userAnswer}
            onChange={(value) => setUserAnswer(q.id, value)}
            disabled={disabled}
          />
        );
      case "short_answer":
        return (
          <ShortAnswerQuestion
            question={q}
            value={typeof userAnswer === "string" ? userAnswer : ""}
            onChange={(value) => setUserAnswer(q.id, value)}
            disabled={disabled}
          />
        );
      case "code":
        return (
          <CodeQuestion
            question={q}
            value={typeof userAnswer === "string" ? userAnswer : ""}
            onChange={(value) => setUserAnswer(q.id, value)}
            disabled={disabled}
          />
        );
      default:
        return null;
    }
  };

  const renderAnswerReveal = (q: QuizQuestion, grade?: QuestionGrade) => {
    const answer = grade?.correctAnswer ?? q.answer;
    if (answer === undefined || answer === null) return null;
    const text = formatAnswer(q.type, answer, q.options);
    if (!text) return null;
    return (
      <div className="q-answer-reveal">
        <span className="q-answer-label">正确答案</span>
        <code className="q-answer-code">{text}</code>
        {(grade?.explanation || q.explanation) && <p className="q-answer-explanation">{grade?.explanation ?? q.explanation}</p>}
      </div>
    );
  };

  const renderAttemptHistory = (q: QuizQuestion, attempts: QuestionAttempt[]) => {
    if (attempts.length === 0) return null;
    const visibleAttempts = attempts.slice(-5);
    return (
      <details className="q-attempt-history">
        <summary>提交历史 {attempts.length}</summary>
        <ol>
          {visibleAttempts.map((attempt, index) => (
            <li key={attempt.id}>
              <span>第 {Math.max(1, attempts.length - visibleAttempts.length + index + 1)} 次 </span>
              <code>{formatAnswer(q.type, attempt.userAnswer, q.options) || "未作答"}</code>
              {attempt.grade && <small>{gradeText(attempt.grade)}</small>}
            </li>
          ))}
        </ol>
      </details>
    );
  };

  const renderModeSwitch = () => (
    <div className="quiz-toolbar" aria-label="答题工具栏">
      <div className="quiz-mode-switch" role="group" aria-label="切换答题模式">
        <button
          type="button"
          className={quiz.mode === "sequential" ? "active" : ""}
          onClick={() => changeMode("sequential")}
          aria-pressed={quiz.mode === "sequential"}
        >
          逐题
        </button>
        <button
          type="button"
          className={quiz.mode === "batch" ? "active" : ""}
          onClick={() => changeMode("batch")}
          aria-pressed={quiz.mode === "batch"}
        >
          整组
        </button>
      </div>
      <label className="quiz-inline-toggle" title="开启后，选择题/填空题判完会自动进入下一题。关闭后会停留在当前题，方便回看。">
        <input type="checkbox" checked={autoAdvanceObjective} onChange={toggleAutoAdvance} />
        <span>自动下一题</span>
      </label>
      <details className="quiz-more">
        <summary aria-label="更多设置">
          <Settings2 size={15} />
        </summary>
        <div className="quiz-more-menu">
          <button type="button" onClick={() => setShowOptionExplanations((value) => !value)}>
            {showOptionExplanations ? "隐藏选项解析" : "显示选项解析"}
          </button>
          <button type="button" onClick={retryWholeQuiz}>
            <RotateCcw size={14} /> 重做整组
          </button>
        </div>
      </details>
    </div>
  );

  if (quiz.mode === "sequential") {
    const disabled = Boolean(currentGrade && currentGrade.status !== "answered");
    return (
      <div className="quiz-view">
        {renderModeSwitch()}
        <div className="quiz-progress quiz-progress-jump">
          <button
            type="button"
            className="quiz-progress-trigger"
            onClick={() => setJumpOpen((open) => !open)}
            aria-expanded={jumpOpen}
            aria-haspopup="dialog"
          >
            第 {currentQuestionIndex + 1} / {questions.length} 题
          </button>
          {jumpOpen && (
            <div className="quiz-jump-panel" role="dialog" aria-label="快速跳题">
              <div className="quiz-jump-grid">
                {questions.map((question, index) => (
                  <button
                    type="button"
                    key={question.id}
                    className={questionJumpClassName(question, index)}
                    onClick={() => jumpToQuestion(index)}
                    title={`第 ${index + 1} 题：${questionJumpLabel(question)}`}
                    aria-current={index === currentQuestionIndex ? "true" : undefined}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
              <div className="quiz-jump-legend" aria-hidden="true">
                <span><i className="pending" />未答</span>
                <span><i className="answered" />已答</span>
                <span><i className="correct" />正确</span>
                <span><i className="wrong" />错误/不会</span>
              </div>
            </div>
          )}
        </div>
        <div className="quiz-progress">
          第 {currentQuestionIndex + 1} / {questions.length} 题
        </div>

        <div className="q-card" data-theme-component="quiz-card" key={currentQ.id}>
          {renderQuestionTools(currentQ)}
          {renderQuestionBody(currentQ, disabled)}
          {currentGrade && currentGrade.status !== "answered" && (
            <div className={`q-feedback ${gradeIsIncorrect(currentGrade) ? "fail" : "ok"}`}>
              {gradeText(currentGrade)}
            </div>
          )}
          {(peeking || currentGrade?.status === "skipped") && renderAnswerReveal(currentQ, currentGrade)}
          {renderAttemptHistory(currentQ, currentAttempts)}
          {deliveryNotice && (
            <div className={`q-delivery q-delivery-${deliveryNotice.tone}`} role="status" aria-live="polite">
              {deliveryNotice.text}
            </div>
          )}

          <div className="q-actions q-actions-compact">
            <div className="q-action-group q-action-nav">
              <button type="button" className="q-btn q-btn-ghost" onClick={goToPrev} disabled={currentQuestionIndex === 0}>
                上一题
              </button>
              <button type="button" className="q-btn q-btn-ghost" onClick={goToNext}>
                {isLast ? "完成" : "下一题"}
              </button>
            </div>
            <div className="q-action-group">
              <button type="button" className="q-btn q-btn-ghost" onClick={peekAnswer}>
                {peeking ? "隐藏答案" : "看答案"}
              </button>
              {currentGrade && (
                <button type="button" className="q-btn q-btn-ghost" onClick={retryCurrentQuestion}>
                  重做
                </button>
              )}
            </div>
            <button type="button" className="q-btn q-btn-warn q-btn-subtle-warn" onClick={giveUp}>
              我不会
            </button>
            {!currentGrade && (
              <button type="button" className="q-btn q-btn-primary q-submit-action" onClick={submitCurrent}>
                提交
              </button>
            )}
          </div>
        </div>

        <p className="quiz-hint">
          快捷键：数字/字母选择选项 · Enter 提交 · Ctrl/⌘+Enter 提交简答 · Shift+Enter 查看答案 · 方向键翻题
        </p>
      </div>
    );
  }

  const togglePeekBatch = (id: string) => {
    setPeekIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="quiz-view quiz-batch">
      {renderModeSwitch()}
      <div className="quiz-progress">共 {questions.length} 题（批量作答）</div>

      <div className="quiz-batch-list">
        {questions.map((question, index) => {
          const grade = questionGrades[question.id];
          const disabled = Boolean(grade && grade.status !== "answered");
          return (
            <div className="q-card" data-theme-component="quiz-card" key={question.id} style={{ "--i": index } as CSSProperties}>
              {renderQuestionTools(question)}
              <div className="q-card-no">第 {index + 1} 题</div>
              {renderQuestionBody(question, disabled)}
              {grade && grade.status !== "answered" && (
                <div className={`q-feedback ${gradeIsIncorrect(grade) ? "fail" : "ok"}`}>
                  {gradeText(grade)}
                </div>
              )}
              {(peekIds[question.id] || grade?.status === "skipped") && renderAnswerReveal(question, grade)}
              {renderAttemptHistory(question, questionAttempts[question.id] ?? [])}
              <div className="q-actions">
                <button type="button" className="q-btn q-btn-ghost" onClick={() => togglePeekBatch(question.id)}>
                  {peekIds[question.id] ? "隐藏答案" : "看答案"}
                </button>
                <button type="button" className="q-btn q-btn-ghost" onClick={() => retryQuestion(question.id)}>
                  重做
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="quiz-batch-footer">
        <button type="button" className="q-btn q-btn-primary" onClick={finishAll}>
          提交全部
        </button>
      </div>
      {deliveryNotice && (
        <div className={`q-delivery q-delivery-${deliveryNotice.tone}`} role="status" aria-live="polite">
          {deliveryNotice.text}
        </div>
      )}
    </div>
  );
}
