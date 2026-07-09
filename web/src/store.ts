/**
 * ExamForge 全局状态(zustand)。
 * 管理 WebSocket 连接状态、当前视图、卡片/测验/结果/进度等渲染数据,
 * 以及做题过程状态(当前题号、用户答案、错题本)。
 */

import { create } from "zustand";
import type {
  Card,
  ChoicePrompt,
  ConnectionStatus,
  CurrentView,
  FavoriteItem,
  Progress,
  Quiz,
  Result,
  ResultItem,
  ResultSummary,
  ServerMessage,
  SessionMeta,
  Widget,
  WrongAnswer,
} from "./types";

interface ExamForgeState {
  /** 连接状态 */
  connectionStatus: ConnectionStatus;
  /** 当前主视图 */
  currentView: CurrentView;
  /** 知识卡片 */
  card: Card | null;
  /** 测验 */
  quiz: Quiz | null;
  /** 结果 */
  result: Result | null;
  /** 进度 */
  progress: Progress | null;
  /** 会话标题 */
  sessionTitle: string;
  /** 仪表盘 widgets */
  dashboardWidgets: Widget[];
  /** Agent 是否在处理中(收到工具消息后置 true,用户发送事件后置 false) */
  agentThinking: boolean;
  /** ask_choice 模态框的当前提示(null 表示不显示) */
  choicePrompt: ChoicePrompt | null;
  /** 专注模式(隐藏侧边栏,主内容区全宽) */
  focusMode: boolean;

  /** 做题状态:sequential 模式当前题号(从 0 起) */
  currentQuestionIndex: number;
  /** 用户各题答案 { q1: 1, q2: "wait()" } */
  userAnswers: Record<string, unknown>;
  /** 内存错题本(做错/跳过的题) */
  wrongAnswers: WrongAnswer[];

  /** 会话列表(sessions_update 推送) */
  sessions: SessionMeta[];
  /** 当前激活会话 id */
  currentSessionId: string;

  /** 收藏列表(favorites_update 推送) */
  favorites: FavoriteItem[];

  /** 更新连接状态 */
  setConnectionStatus: (status: ConnectionStatus) => void;
  /** 按 tool 字段分发后端消息,更新对应状态 */
  dispatch: (msg: ServerMessage) => void;
  /** 清空主内容区 */
  clearBoard: () => void;
  /** 设置会话列表与当前激活会话(sessions_update 时调用) */
  setSessions: (sessions: SessionMeta[], currentId: string) => void;

  /** 设置 Agent 思考状态 */
  setAgentThinking: (thinking: boolean) => void;
  /** 切换专注模式 */
  toggleFocusMode: () => void;
  /** 下一题(sequential) */
  nextQuestion: () => void;
  /** 上一题(sequential) */
  prevQuestion: () => void;
  /** 设置某题答案 */
  setUserAnswer: (id: string, value: unknown) => void;
  /** 加入错题本 */
  addWrongAnswer: (item: WrongAnswer) => void;
  /** 从错题本移除指定索引的条目 */
  removeWrongAnswer: (index: number) => void;
  /** 收到新 quiz 时重置做题状态(index=0, answers={},不清错题本) */
  resetQuiz: (quiz: Quiz) => void;
  /** 关闭 ask_choice 模态框 */
  clearChoice: () => void;
}

export const useExamForgeStore = create<ExamForgeState>()((set, get) => ({
  connectionStatus: "disconnected",
  currentView: "empty",
  card: null,
  quiz: null,
  result: null,
  progress: null,
  sessionTitle: "ExamForge",
  dashboardWidgets: [],
  agentThinking: false,
  choicePrompt: null,
  focusMode: false,

  currentQuestionIndex: 0,
  userAnswers: {},
  wrongAnswers: [],

  sessions: [],
  currentSessionId: "default",

  favorites: [],

  setConnectionStatus: (status) => set({ connectionStatus: status }),

  dispatch: (msg) => {
    switch (msg.tool) {
      case "show_card":
        set({ card: { title: msg.title, content: msg.content }, currentView: "card" });
        break;
      case "show_quiz": {
        // 收到新 quiz:重置做题状态(保留错题本)
        const quiz: Quiz = { mode: msg.mode, questions: msg.questions };
        get().resetQuiz(quiz);
        break;
      }
      case "show_result":
        set({
          result: {
            results: msg.results as ResultItem[],
            summary: msg.summary as ResultSummary | undefined,
          },
          currentView: "result",
        });
        break;
      case "set_progress":
        set({ progress: { percent: msg.percent, label: msg.label ?? null } });
        break;
      case "set_session_title":
        set({ sessionTitle: msg.title });
        break;
      case "update_dashboard":
        set({ dashboardWidgets: msg.widgets });
        break;
      case "clear_board":
        set({
          card: null,
          quiz: null,
          result: null,
          progress: null,
          currentView: "empty",
        });
        break;
      case "ask_choice":
        // 弹出 ask_choice 模态框,等待用户在 ChoiceModal 中选择
        set({
          choicePrompt: { question: msg.question, options: msg.options },
        });
        break;
      case "sessions_update": {
        // 切换会话时(currentSessionId 变化)清空内存视图,避免显示旧会话数据。
        // 保留 sessions / currentSessionId(刚设置)和 sessionTitle(随会话更新)。
        const oldId = get().currentSessionId;
        const switched = oldId !== msg.currentId;
        if (switched) {
          set({
            sessions: msg.sessions,
            currentSessionId: msg.currentId,
            wrongAnswers: [],
            dashboardWidgets: [],
            quiz: null,
            card: null,
            result: null,
            progress: null,
            currentView: "empty",
            currentQuestionIndex: 0,
            userAnswers: {},
          });
        } else {
          set({
            sessions: msg.sessions,
            currentSessionId: msg.currentId,
          });
        }
        break;
      }
      case "favorites_update":
        set({ favorites: msg.favorites });
        break;
      default:
        break;
    }
  },

  clearBoard: () =>
    set({
      card: null,
      quiz: null,
      result: null,
      progress: null,
      currentView: "empty",
    }),

  setSessions: (sessions, currentId) =>
    set({ sessions, currentSessionId: currentId }),

  nextQuestion: () => set((s) => ({ currentQuestionIndex: s.currentQuestionIndex + 1 })),
  prevQuestion: () =>
    set((s) => ({ currentQuestionIndex: Math.max(0, s.currentQuestionIndex - 1) })),
  setUserAnswer: (id, value) =>
    set((s) => ({ userAnswers: { ...s.userAnswers, [id]: value } })),
  addWrongAnswer: (item) => set((s) => ({ wrongAnswers: [...s.wrongAnswers, item] })),
  removeWrongAnswer: (index) =>
    set((s) => ({
      wrongAnswers: s.wrongAnswers.filter((_, i) => i !== index),
    })),
  resetQuiz: (quiz) =>
    set({
      quiz,
      currentQuestionIndex: 0,
      userAnswers: {},
      currentView: "quiz",
    }),
  clearChoice: () => set({ choicePrompt: null }),
  setAgentThinking: (thinking) => set({ agentThinking: thinking }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
}));
