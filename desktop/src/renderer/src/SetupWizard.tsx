// desktop/src/renderer/src/SetupWizard.tsx
/**
 * 多客户端配置向导:detect → select → writing → done
 * 检测 Claude Desktop / Claude CLI / Codex / Cursor / Trae 五个客户端,
 * 让用户勾选要配哪个,然后批量写入所有勾选的客户端配置。
 */
import { useEffect, useState } from "react";

type AgentKind = "claude-desktop" | "claude-cli" | "codex" | "cursor" | "trae";

interface DetectedAgent {
  id: string;
  kind: AgentKind;
  name: string;
  configPath: string;
  /** 程序本身是否已安装(检测 exe/命令/注册表,而非配置文件) */
  installed: boolean;
  /** MCP 配置文件是否已存在(之前已配过 MCP) */
  configured: boolean;
}

interface WriteResult {
  ok: boolean;
  configPath?: string;
  error?: string;
  backupPath?: string;
}

interface AgentWriteOutcome {
  agent: DetectedAgent;
  result: WriteResult;
}

type Step = "detect" | "select" | "writing" | "done";

interface SetupWizardProps {
  onComplete: () => void;
}

export function SetupWizard({ onComplete }: SetupWizardProps) {
  const [step, setStep] = useState<Step>("detect");
  const [agents, setAgents] = useState<DetectedAgent[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [outcomes, setOutcomes] = useState<AgentWriteOutcome[]>([]);
  const [writeError, setWriteError] = useState<string | null>(null);

  const api = window.moereviewDesktop;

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
      // 默认勾选程序已安装的(程序装了 + 还没配过 MoeReview 的最该配)
      setSelected(new Set(list.filter((a) => a.installed).map((a) => a.id)));
    } catch (err) {
      setDetectError(err instanceof Error ? err.message : String(err));
      setAgents([]);
      setSelected(new Set());
    } finally {
      setDetecting(false);
    }
  }

  function toggleAgent(id: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleWrite(): Promise<void> {
    setStep("writing");
    setWriteError(null);
    setOutcomes([]);
    const results: AgentWriteOutcome[] = [];
    try {
      for (const agentId of selected) {
        const agent = agents.find((a) => a.id === agentId);
        if (!agent) continue;
        const result = await api.config.writeAgentConfig(agentId);
        results.push({ agent, result });
        setOutcomes([...results]);
      }
      await api.markLaunched().catch(() => {
        // markLaunched 失败不阻塞流程
      });
      setStep("done");
    } catch (err) {
      setWriteError(err instanceof Error ? err.message : String(err));
      setOutcomes([...results]);
      setStep("done");
    }
  }

  const installedCount = agents.filter((a) => a.installed).length;
  const selectedCount = selected.size;

  return (
    <div className="mr-wizard">
      <div className="mr-wizard-card">
        <header className="mr-wizard-header">
          <h1 className="mr-wizard-title">配置 MoeReview MCP</h1>
          <p className="mr-wizard-subtitle">
            让你的 AI 客户端能够连接 MoeReview 工作台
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
          {step === "select" && (
            <SelectStep
              agents={agents}
              selected={selected}
              onToggle={toggleAgent}
            />
          )}
          {step === "writing" && (
            <WritingStep outcomes={outcomes} total={selectedCount} />
          )}
          {step === "done" && (
            <DoneStep outcomes={outcomes} error={writeError} />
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
                onClick={() => setStep("select")}
                disabled={detecting || installedCount === 0}
              >
                下一步
              </button>
            </>
          )}
          {step === "select" && (
            <>
              <button
                type="button"
                className="mr-btn"
                onClick={() => setStep("detect")}
              >
                返回
              </button>
              <button
                type="button"
                className="mr-btn mr-btn-primary"
                onClick={() => void handleWrite()}
                disabled={selectedCount === 0}
              >
                写入配置({selectedCount})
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
  if (step === "detect") return "第 1 步 / 共 4 步:检测已安装的 MCP 客户端";
  if (step === "select") return "第 2 步 / 共 4 步:选择要配置的客户端";
  if (step === "writing") return "第 3 步 / 共 4 步:写入配置";
  return "第 4 步 / 共 4 步:完成";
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
          检测失败:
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
        请先安装 Claude Desktop / Claude CLI / Codex / Cursor / Trae 中的一个,再运行本向导。
      </div>
    );
  }

  return (
    <>
      {agents.map((agent) => {
        const { label, cls } = agentStatus(agent);
        return (
          <div className="mr-wizard-row" key={agent.id}>
            <div>
              <div className="mr-wizard-row-name">{agent.name}</div>
              <div className="mr-wizard-row-meta">{agent.configPath}</div>
            </div>
            <span className={`mr-wizard-row-status ${cls}`}>{label}</span>
          </div>
        );
      })}
      {!agents.some((a) => a.installed) && (
        <div className="mr-wizard-info">
          未检测到任何已安装的客户端程序。请先安装至少一个,然后点击"重新检测"。
          <br />
          <span style={{ fontSize: 12, color: "#57606a" }}>
            提示:配置文件存在但程序未检测到时,可能是程序已被卸载但配置残留,仍可勾选写入。
          </span>
        </div>
      )}
    </>
  );
}

/** 根据 installed/configured 组合返回状态标签和 CSS class */
function agentStatus(agent: DetectedAgent): { label: string; cls: string } {
  if (agent.installed && agent.configured) {
    return { label: "已就绪", cls: "mr-wizard-status-installed" };
  }
  if (agent.installed && !agent.configured) {
    return { label: "待配置", cls: "mr-wizard-status-missing" };
  }
  if (!agent.installed && agent.configured) {
    return { label: "程序缺失", cls: "mr-wizard-status-error" };
  }
  return { label: "未安装", cls: "mr-wizard-status-missing" };
}

function SelectStep({
  agents,
  selected,
  onToggle,
}: {
  agents: DetectedAgent[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  const installed = agents.filter((a) => a.installed);
  const notInstalled = agents.filter((a) => !a.installed);

  return (
    <>
      <div className="mr-wizard-info">
        勾选要配置 MoeReview 的客户端(可多选)。程序未安装的也可勾选,会自动创建配置文件。
      </div>
      {installed.length > 0 && (
        <div className="mr-wizard-section-title">程序已安装</div>
      )}
      {installed.map((agent) => {
        const { label, cls } = agentStatus(agent);
        return (
          <label className="mr-wizard-row mr-wizard-check" key={agent.id}>
            <div>
              <div className="mr-wizard-row-name">{agent.name}</div>
              <div className="mr-wizard-row-meta">{agent.configPath}</div>
            </div>
            <span
              className={`mr-wizard-row-status ${cls}`}
              style={{ marginRight: 10 }}
            >
              {label}
            </span>
            <input
              type="checkbox"
              checked={selected.has(agent.id)}
              onChange={() => onToggle(agent.id)}
            />
          </label>
        );
      })}
      {notInstalled.length > 0 && (
        <div className="mr-wizard-section-title">程序未安装(仍可写入配置)</div>
      )}
      {notInstalled.map((agent) => {
        const { label, cls } = agentStatus(agent);
        return (
          <label className="mr-wizard-row mr-wizard-check" key={agent.id}>
            <div>
              <div className="mr-wizard-row-name">{agent.name}</div>
              <div className="mr-wizard-row-meta">{agent.configPath}</div>
            </div>
            <span
              className={`mr-wizard-row-status ${cls}`}
              style={{ marginRight: 10 }}
            >
              {label}
            </span>
            <input
              type="checkbox"
              checked={selected.has(agent.id)}
              onChange={() => onToggle(agent.id)}
            />
          </label>
        );
      })}
    </>
  );
}

function WritingStep({
  outcomes,
  total,
}: {
  outcomes: AgentWriteOutcome[];
  total: number;
}) {
  return (
    <div className="mr-wizard-info">
      <span className="mr-wizard-spinner" />
      正在写入配置…({outcomes.length}/{total})
      <div style={{ marginTop: 12 }}>
        {outcomes.map((o) => (
          <div key={o.agent.id} className="mr-wizard-row-meta">
            {o.agent.name}:{o.result.ok ? "✓ 成功" : "✗ 失败"}
          </div>
        ))}
      </div>
    </div>
  );
}

function DoneStep({
  outcomes,
  error,
}: {
  outcomes: AgentWriteOutcome[];
  error: string | null;
}) {
  const successCount = outcomes.filter((o) => o.result.ok).length;
  const failed = outcomes.filter((o) => !o.result.ok);

  return (
    <div className="mr-wizard-done">
      <div className="mr-wizard-done-icon">{successCount > 0 ? "✓" : "!"}</div>
      <div className="mr-wizard-done-text">
        {successCount > 0
          ? `成功配置 ${successCount} 个客户端!`
          : "全部写入失败"}
      </div>
      {outcomes.map((o) => (
        <div
          key={o.agent.id}
          className="mr-wizard-row"
          style={{ marginTop: 8, fontSize: 13 }}
        >
          <div>
            <div className="mr-wizard-row-name">
              {o.result.ok ? "✓" : "✗"} {o.agent.name}
            </div>
            {o.result.configPath && (
              <div className="mr-wizard-row-meta">{o.result.configPath}</div>
            )}
            {o.result.backupPath && (
              <div className="mr-wizard-row-meta">
                备份:{o.result.backupPath}
              </div>
            )}
            {!o.result.ok && o.result.error && (
              <div
                className="mr-wizard-row-meta"
                style={{ color: "#82071e" }}
              >
                错误:{o.result.error}
              </div>
            )}
          </div>
        </div>
      ))}
      {error && (
        <div
          className="mr-wizard-info"
          style={{
            marginTop: 12,
            background: "#ffeef0",
            borderColor: "#ff9eb1",
            color: "#82071e",
          }}
        >
          写入过程出错:{error}
        </div>
      )}
      <div className="mr-wizard-info" style={{ marginTop: 16, textAlign: "left" }}>
        <strong>下一步:</strong>
        <ol style={{ margin: "8px 0 0 18px", padding: 0 }}>
          <li>完全退出已配置的客户端(含托盘图标)</li>
          <li>重新启动客户端</li>
          <li>在客户端中说"用 MoeReview 开始复习"验证连接</li>
        </ol>
      </div>
      {failed.length > 0 && (
        <div className="mr-wizard-row-meta" style={{ marginTop: 8 }}>
          失败的客户端可稍后重试,不影响已成功的客户端使用。
        </div>
      )}
    </div>
  );
}
