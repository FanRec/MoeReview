import { useEffect } from "react";
import { useExamForgeStore } from "../store";
import { useWorkspaceStore } from "../workspaceStore";

const FULLSCREEN_TARGET_ID = "moereview-app";

function getFullscreenTarget(): HTMLElement | null {
  return document.getElementById(FULLSCREEN_TARGET_ID);
}

export async function toggleFocusModeFullscreen(): Promise<void> {
  const { focusMode, setFocusMode } = useExamForgeStore.getState();
  const target = getFullscreenTarget();

  if (focusMode) {
    setFocusMode(false);
    if (document.fullscreenElement === target) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        console.warn("退出专注模式全屏失败", error);
      }
    }
    return;
  }

  useWorkspaceStore.getState().closeQa();
  setFocusMode(true);

  if (!target?.requestFullscreen || document.fullscreenElement === target) return;

  try {
    await target.requestFullscreen({ navigationUI: "hide" });
  } catch (error) {
    // 浏览器拒绝全屏时仍保留无干扰布局，避免入口完全失效。
    console.warn("浏览器拒绝进入全屏，已回退为沉浸布局", error);
  }
}

export function useFocusModeFullscreen(): void {
  useEffect(() => {
    const syncFullscreenState = () => {
      const target = getFullscreenTarget();
      const { focusMode, setFocusMode } = useExamForgeStore.getState();

      if (document.fullscreenElement === target) {
        if (!focusMode) setFocusMode(true);
        return;
      }

      // 用户按 Esc 或浏览器主动退出全屏时同步恢复普通布局。
      if (focusMode && document.fullscreenElement === null) setFocusMode(false);
    };

    document.addEventListener("fullscreenchange", syncFullscreenState);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);
}
