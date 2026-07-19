// desktop/src/renderer/src/SetupWizard.tsx
/**
 * 最简配置向导：3 步状态机 detect → confirm → done
 * 系统默认字体、系统默认颜色、对称布局。目标是"能用 + 不丑"。
 */
import { useEffect, useState } from "react";

interface DetectedAgent {
  id: string;
  name: string;
  configPath: string;
  installed: boolean;
}

interface WriteResult {
  ok: boolean;
  configPath?: string;
  error?: string;
  backupPath?: string;
}

type Step = "detect" | "confirm" | "done";

interface SetupWizardProps {
  /** 完成后回调（用户点击"进入工作台"） */
  onComplete: () => void;
}

export function SetupWizard({ onComplete }: SetupWizardProps) {
  const [step, setStep] = useState<Step>("detect");
  const [agents, setAgents] = useState<DetectedAgent[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [writeResult, setWriteResult] = useState<WriteResult | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);

  const api = window.moereviewDesktop;

  // 进入 detect 步骤时自动检测一次
  useEffect(() => {
    if (step !== "detect") return;
    void runDetect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function runDetect(): Promise<void> {
    setDetecting(true);
    setDetectError(null);
    try {
      const list = await api.config.detectAgents();
      setAgents(list);
    } catch (err) {
      setDetectError(err instanceof Error ? err.message : String(err));
      setAgents([]);
    } finally {
      setDetecting(false);
    }
  }

  async function handleWrite(): Promise<void> {
    setWriting(true);
    setWriteError(null);
    try {
      const result = await api.config.writeClaudeConfig();
      setWriteResult(result);
      if (result.ok) {
        await api.markLaunched().catch(() => {
          // markLaunched 失败不阻塞流程
        });
        setStep("done");
      } else {
        setWriteError(result.error ?? "未知错误");
      }
    } catch (err) {
      setWriteError(err instanceof Error ? err.message : String(err));
    } finally {
      setWriting(false);
    }
  }

  const claudeAgent = agents.find((a) => a.id === "claude") ?? null;
  const hasClaude = claudeAgent?.installed === true;

  return (
    <div className="mr-wizard">
      <div className="mr-wizard-card">
        <header className="mr-wizard-header">
          <h1 className="mr-wizard-title">配置 MoeReview MCP</h1>
          <p className="mr-wizard-subtitle">
            让 Claude Desktop 能够连接 MoeReview 工作台
          </p>
          <p className="mr-wizard-step">{stepLabel(step)}</p>
        </header>

        <section className="mr-wizard-body">
          {step === "detect" && (
            <DetectStep
              detecting={detecting}
              agents={agents}
              error={detectError}
              onRetry={() => void runDetect()}
            />
          )}
          {step === "confirm" && (
            <ConfirmStep
              claudeAgent={claudeAgent}
              hasClaude={hasClaude}
              writing={writing}
              error={writeError}
            />
          )}
          {step === "done" && (
            <DoneStep result={writeResult} />
          )}
        </section>

        <footer className="mr-wizard-actions">
          {step === "detect" && (
            <>
              <button
                type="button"
                className="mr-btn"
                onClick={() => void runDetect()}
                disabled={detecting}
              >
                重新检测
              </button>
              <button
                type="button"
                className="mr-btn mr-btn-primary"
                onClick={() => setStep("confirm")}
                disabled={detecting}
              >
                下一步
              </button>
            </>
          )}
          {step === "confirm" && (
            <>
              <button
                type="button"
                className="mr-btn"
                onClick={() => setStep("detect")}
                disabled={writing}
              >
                返回
              </button>
              <button
                type="button"
                className="mr-btn mr-btn-primary"
                onClick={() => void handleWrite()}
                disabled={writing || !hasClaude}
              >
                {writing ? "写入中…" : "写入配置"}
              </button>
            </>
          )}
          {step === "done" && (
            <button
              type="button"
              className="mr-btn mr-btn-primary"
              onClick={onComplete}
            >
              进入工作台
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function stepLabel(step: Step): string {
  if (step === "detect") return "第 1 步 / 共 3 步：检测 Claude Desktop";
  if (step === "confirm") return "第 2 步 / 共 3 步：确认并写入配置";
  return "第 3 步 / 共 3 步：完成";
}

// ---------- 步骤组件 ----------

function DetectStep({
  detecting,
  agents,
  error,
  onRetry,
}: {
  detecting: boolean;
  agents: DetectedAgent[];
  error: string | null;
  onRetry: () => void;
}) {
  if (detecting && agents.length === 0) {
    return (
      <div className="mr-wizard-info">
        <span className="mr-wizard-spinner" />
        正在检测已安装的 MCP 客户端…
      </div>
    );
  }

  if (error && agents.length === 0) {
    return (
      <>
        <div className="mr-wizard-info">
          检测失败：
          <div style={{ marginTop: 6, color: "#82071e" }}>{error}</div>
        </div>
        <button type="button" className="mr-btn" onClick={onRetry}>
          重试
        </button>
      </>
    );
  }

  if (agents.length === 0) {
    return (
      <div className="mr-wizard-info">
        未检测到任何 MCP 客户端。
        <br />
        请先安装 Claude Desktop 后再运行本向导。
      </div>
    );
  }

  return (
    <>
      {agents.map((agent) => (
        <div className="mr-wizard-row" key={agent.id}>
          <div>
            <div className="mr-wizard-row-name">{agent.name}</div>
            <div className="mr-wizard-row-meta">{agent.configPath}</div>
          </div>
          <span
            className={`mr-wizard-row-status ${
              agent.installed
                ? "mr-wizard-status-installed"
                : "mr-wizard-status-missing"
            }`}
          >
            {agent.installed ? "已安装" : "未安装"}
          </span>
        </div>
      ))}
      {!agents.some((a) => a.installed) && (
        <div className="mr-wizard-info">
          未检测到已安装的 Claude Desktop。请先安装后点击"重新检测"。
        </div>
      )}
    </>
  );
}

function ConfirmStep({
  claudeAgent,
  hasClaude,
  writing,
  error,
}: {
  claudeAgent: DetectedAgent | null;
  hasClaude: boolean;
  writing: boolean;
  error: string | null;
}) {
  if (!claudeAgent) {
    return (
      <div className="mr-wizard-info">
        未检测到 Claude Desktop 配置路径，请返回上一步重新检测。
      </div>
    );
  }

  if (!hasClaude) {
    return (
      <div className="mr-wizard-info">
        Claude Desktop 未安装，无法写入配置。请先安装 Claude Desktop。
      </div>
    );
  }

  return (
    <>
      <div className="mr-wizard-info">
        将在以下路径写入 MCP 配置：
        <div style={{ marginTop: 6 }}>
          <code>{claudeAgent.configPath}</code>
        </div>
        <div style={{ marginTop: 8 }}>
          写入前会自动备份原文件（<code>.moereview.bak</code>），可随时还原。
        </div>
      </div>
      {error && (
        <div className="mr-wizard-info" style={{ background: "#ffeef0", borderColor: "#ff9eb1", color: "#82071e" }}>
          写入失败：{error}
        </div>
      )}
      {writing && (
        <div className="mr-wizard-info">
          <span className="mr-wizard-spinner" />
          正在写入配置…
        </div>
      )}
    </>
  );
}

function DoneStep({ result }: { result: WriteResult | null }) {
  return (
    <div className="mr-wizard-done">
      <div className="mr-wizard-done-icon">✓</div>
      <div className="mr-wizard-done-text">MCP 配置已成功写入！</div>
      {result?.configPath && (
        <div className="mr-wizard-row-meta" style={{ textAlign: "center" }}>
          {result.configPath}
        </div>
      )}
      {result?.backupPath && (
        <div className="mr-wizard-row-meta" style={{ textAlign: "center", marginTop: 6 }}>
          备份已保存：{result.backupPath}
        </div>
      )}
      <div className="mr-wizard-info" style={{ marginTop: 16, textAlign: "left" }}>
        <strong>下一步：</strong>
        <ol style={{ margin: "8px 0 0 18px", padding: 0 }}>
          <li>完全退出 Claude Desktop（含托盘图标）</li>
          <li>重新启动 Claude Desktop</li>
          <li>在 Claude 中说"用 MoeReview 开始复习"验证连接</li>
        </ol>
      </div>
    </div>
  );
}
