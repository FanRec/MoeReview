/**
 * 即时问答配置面板(modal)。
 *
 * - 字段:API Base URL / API Key(password)/ 模型名 / 系统提示(可选)
 * - 保存到 localStorage(key: examforge-quick-qa-config)
 * - 清除配置按钮
 * - 不发后端,API Key 只存本地
 */

import { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, LoaderCircle, X } from "lucide-react";
import type { QuickQaConfig } from "../types";
import type { ThinkingEffort } from "../services/quickQa";
import {
  DEFAULT_QUICK_QA_CONFIG,
  clearQuickQaConfig,
  loadQuickQaConfig,
  saveQuickQaConfig,
  testQuickQaConnection,
} from "../services/quickQa";

interface QuickQaSettingsProps {
  /** 是否显示 */
  open: boolean;
  /** 关闭回调 */
  onClose: () => void;
  /** 配置变化时回调(保存后/清除后通知父组件刷新可用状态) */
  onConfigChange?: (config: QuickQaConfig) => void;
}

export function QuickQaSettings({
  open,
  onClose,
  onConfigChange,
}: QuickQaSettingsProps) {
  const [baseUrl, setBaseUrl] = useState(DEFAULT_QUICK_QA_CONFIG.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(DEFAULT_QUICK_QA_CONFIG.model);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [memory, setMemory] = useState(true);
  const [thinkingEnabled, setThinkingEnabled] = useState(false);
  const [thinkingEffort, setThinkingEffort] = useState<ThinkingEffort>("medium");
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // 打开时从 localStorage 读取最新配置回填
  useEffect(() => {
    if (!open) return;
    const cfg = loadQuickQaConfig();
    setBaseUrl(cfg.baseUrl);
    setApiKey(cfg.apiKey);
    setModel(cfg.model);
    setSystemPrompt(cfg.systemPrompt ?? "");
    // 兼容旧配置(无 memory 字段默认 true)
    setMemory(cfg.memory === false ? false : true);
    setThinkingEnabled(cfg.thinkingEnabled === true);
    setThinkingEffort(cfg.thinkingEffort ?? "medium");
    setShowKey(false);
    setTestResult(null);
  }, [open]);

  // Esc 关闭
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = () => {
    const config: QuickQaConfig = {
      baseUrl: baseUrl.trim() || DEFAULT_QUICK_QA_CONFIG.baseUrl,
      apiKey: apiKey.trim(),
      model: model.trim() || DEFAULT_QUICK_QA_CONFIG.model,
      systemPrompt: systemPrompt.trim() || undefined,
      memory,
      thinkingEnabled,
      thinkingEffort,
    };
    saveQuickQaConfig(config);
    onConfigChange?.(config);
    onClose();
  };

  const handleClear = () => {
    clearQuickQaConfig();
    setBaseUrl(DEFAULT_QUICK_QA_CONFIG.baseUrl);
    setApiKey("");
    setModel(DEFAULT_QUICK_QA_CONFIG.model);
    setSystemPrompt("");
    setMemory(true);
    setThinkingEnabled(false);
    setThinkingEffort("medium");
    onConfigChange?.({ ...DEFAULT_QUICK_QA_CONFIG, apiKey: "" });
  };

  const currentConfig = (): QuickQaConfig => ({
    baseUrl: baseUrl.trim() || DEFAULT_QUICK_QA_CONFIG.baseUrl,
    apiKey: apiKey.trim(),
    model: model.trim() || DEFAULT_QUICK_QA_CONFIG.model,
    systemPrompt: systemPrompt.trim() || undefined,
    memory,
    thinkingEnabled,
    thinkingEffort,
  });

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await testQuickQaConnection(currentConfig());
      setTestResult({ ok: true, message: "连接成功，模型可以正常响应。" });
    } catch (error) {
      setTestResult({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="qa-settings-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="即时问答配置"
    >
      <div
        className="qa-settings-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="qa-settings-head">
          <h3 className="qa-settings-title">即时问答配置</h3>
          <button
            type="button"
            className="qa-settings-close"
            onClick={onClose}
            aria-label="关闭"
          >
            <X size={18} />
          </button>
        </div>

        <p className="qa-settings-hint">
          配置仅保存在本地(localStorage),API Key 不会发送到后端。
        </p>

        <div className="qa-settings-field">
          <label className="qa-settings-label" htmlFor="qa-base-url">
            API Base URL
          </label>
          <input
            id="qa-base-url"
            className="qa-settings-input"
            type="text"
            placeholder="https://api.deepseek.com/v1"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </div>

        <div className="qa-settings-field">
          <label className="qa-settings-label" htmlFor="qa-api-key">
            API Key
          </label>
          <div className="qa-settings-key-row">
            <input
              id="qa-api-key"
              className="qa-settings-input"
              type={showKey ? "text" : "password"}
              placeholder="sk-..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              spellCheck={false}
              autoComplete="off"
            />
            <button
              type="button"
              className="qa-settings-key-toggle"
              onClick={() => setShowKey((s) => !s)}
              title={showKey ? "隐藏" : "显示"}
            >
              {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <div className="qa-settings-field">
          <label className="qa-settings-label" htmlFor="qa-model">
            模型名
          </label>
          <input
            id="qa-model"
            className="qa-settings-input"
            type="text"
            placeholder="deepseek-chat / gpt-4o-mini"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </div>

        <div className="qa-settings-field">
          <label className="qa-settings-label" htmlFor="qa-system-prompt">
            系统提示(可选)
          </label>
          <textarea
            id="qa-system-prompt"
            className="qa-settings-textarea"
            placeholder="你是复习助手,简洁回答"
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={3}
          />
        </div>

        <div className="qa-settings-field qa-settings-toggle-row">
          <div className="qa-settings-toggle-text">
            <span className="qa-settings-toggle-title">多轮记忆</span>
            <span className="qa-settings-toggle-desc">
              {memory ? "ON:携带历史对话,支持上下文追问" : "OFF:每次独立问答,不带历史"}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={memory}
            aria-label="多轮记忆开关"
            className={`qa-toggle${memory ? " on" : ""}`}
            onClick={() => setMemory((m) => !m)}
          >
            <span className="qa-toggle-knob" />
          </button>
        </div>

        <div className="qa-settings-field qa-settings-toggle-row">
          <div className="qa-settings-toggle-text">
            <span className="qa-settings-toggle-title">思考模式</span>
            <span className="qa-settings-toggle-desc">请求支持推理的模型先思考再回答</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={thinkingEnabled}
            aria-label="思考模式开关"
            className={`qa-toggle${thinkingEnabled ? " on" : ""}`}
            onClick={() => setThinkingEnabled((value) => !value)}
          >
            <span className="qa-toggle-knob" />
          </button>
        </div>

        {thinkingEnabled && (
          <div className="qa-settings-field">
            <span className="qa-settings-label">思考强度</span>
            <div className="qa-settings-segmented" aria-label="思考强度">
              {(["low", "medium", "high"] as ThinkingEffort[]).map((effort) => (
                <button type="button" key={effort} className={thinkingEffort === effort ? "active" : ""} onClick={() => setThinkingEffort(effort)}>
                  {{ low: "低", medium: "中", high: "高" }[effort]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="qa-settings-actions">
          <button
            type="button"
            className="qa-settings-btn qa-settings-btn-ghost"
            onClick={handleClear}
          >
            清除配置
          </button>
          <button
            type="button"
            className="qa-settings-btn qa-settings-btn-ghost"
            onClick={() => void handleTest()}
            disabled={testing}
          >
            {testing ? <LoaderCircle size={15} className="spin" /> : <CheckCircle2 size={15} />}
            测试连接
          </button>
          <button
            type="button"
            className="qa-settings-btn qa-settings-btn-primary"
            onClick={handleSave}
          >
            保存
          </button>
        </div>
        {testResult && (
          <p className={`qa-connection-result${testResult.ok ? " is-ok" : " is-error"}`} role="status">
            {testResult.message}
          </p>
        )}
      </div>
    </div>
  );
}
