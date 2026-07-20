// desktop/src/renderer/src/DesktopBootstrap.tsx
/**
 * 桌面端启动器:
 * 1. 顶层固定 TitleBar(frameless 窗口的自定义标题栏,可拖拽 + 窗口控制按钮)
 * 2. 从主进程获取 Hub URL 并注入到 window.__MOEREVIEW_HUB_URL__
 * 3. 检测是否首次启动,首次启动则显示 SetupWizard
 * 4. 否则直接渲染懒加载的 App
 */
import { Suspense, lazy, useEffect, useState } from "react";
import { SetupWizard } from "./SetupWizard";
import { TitleBar } from "./TitleBar";

type BootstrapState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "wizard" }
  | { kind: "ready" };

interface DesktopBootstrapProps {
  /** 懒加载的 App 模块工厂,仅传给 lazy() 一次 */
  appLoader: () => Promise<{ default: React.ComponentType }>;
}

export function DesktopBootstrap({ appLoader }: DesktopBootstrapProps): React.ReactElement {
  // 仅在初次渲染时创建 lazy 组件实例,避免每次渲染都新建
  const [LazyApp] = useState(() => lazy(appLoader));
  const [state, setState] = useState<BootstrapState>({ kind: "loading" });

  const api = window.moereviewDesktop;

  // 初始化:注入 Hub URL + 检测首启动
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const hubUrl = await api.getHubUrl();
        if (!hubUrl) {
          if (!cancelled) {
            setState({ kind: "error", message: "Hub 未启动,请重启 MoeReview 桌面端。" });
          }
          return;
        }
        // 注入 Hub URL,供 web 端 getHubOrigin() 读取
        (window as unknown as { __MOEREVIEW_HUB_URL__?: string }).__MOEREVIEW_HUB_URL__ = hubUrl;

        const firstLaunch = await api.isFirstLaunch();
        if (cancelled) return;

        setState({ kind: firstLaunch ? "wizard" : "ready" });
      } catch (err) {
        if (!cancelled) {
          setState({
            kind: "error",
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleWizardComplete(): void {
    setState({ kind: "ready" });
  }

  return (
    <div className="mr-desktop-shell">
      <TitleBar />
      <div className="mr-desktop-main">
        {state.kind === "loading" && (
          <div className="mr-bootstrap">
            <div className="mr-bootstrap-card">
              <h2 className="mr-bootstrap-title">
                <span className="mr-wizard-spinner" />
                正在启动 MoeReview…
              </h2>
              <p className="mr-bootstrap-text">正在准备本地工作台,请稍候</p>
            </div>
          </div>
        )}

        {state.kind === "error" && (
          <div className="mr-bootstrap">
            <div className="mr-bootstrap-card">
              <h2 className="mr-bootstrap-title">启动失败</h2>
              <p className="mr-bootstrap-text">MoeReview 无法启动,请尝试重启应用。</p>
              <div className="mr-bootstrap-error">{state.message}</div>
            </div>
          </div>
        )}

        {state.kind === "wizard" && <SetupWizard onComplete={handleWizardComplete} />}

        {state.kind === "ready" && (
          <Suspense
            fallback={
              <div className="mr-bootstrap">
                <div className="mr-bootstrap-card">
                  <h2 className="mr-bootstrap-title">
                    <span className="mr-wizard-spinner" />
                    正在加载工作台…
                  </h2>
                </div>
              </div>
            }
          >
            <LazyApp />
          </Suspense>
        )}
      </div>
    </div>
  );
}
