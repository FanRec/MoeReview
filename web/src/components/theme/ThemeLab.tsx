import { Copy, RotateCcw } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { builtInThemes } from "../../theme/presets";
import { useThemeStore } from "../../theme/themeStore";
import type { ThemeDefinition } from "../../theme/types";
import { TokenEditor } from "./TokenEditor";
import { ThemeRecovery } from "./ThemeRecovery";

const CustomCssEditor = lazy(() => import("./CustomCssEditor").then((module) => ({ default: module.CustomCssEditor })));
const ThemeSourceEditor = lazy(() => import("./ThemeSourceEditor").then((module) => ({ default: module.ThemeSourceEditor })));

const VARIANT_OPTIONS = {
  navigation: ["rail", "sidebar", "floating", "bottom"],
  header: ["standard", "minimal", "hidden"],
  content: ["document", "workspace", "wide"],
  cards: ["flat", "outlined", "filled", "elevated"],
  composer: ["docked", "floating", "minimal"],
} as const;

const VARIANT_LABELS: Record<keyof ThemeDefinition["variants"], string> = {
  navigation: "导航", header: "顶栏", content: "内容", cards: "卡片", composer: "提问栏",
};

export function ThemeLab() {
  const [section, setSection] = useState<"visual" | "source" | "css" | "recovery">("visual");
  const activeThemeId = useThemeStore((state) => state.activeThemeId);
  const customThemes = useThemeStore((state) => state.customThemes);
  const createEditableCopy = useThemeStore((state) => state.createEditableCopy);
  const updateVariant = useThemeStore((state) => state.updateVariant);
  const updateLayout = useThemeStore((state) => state.updateLayout);
  const resetActiveTheme = useThemeStore((state) => state.resetActiveTheme);
  const theme = customThemes.find((item) => item.id === activeThemeId) ?? builtInThemes.find((item) => item.id === activeThemeId) ?? builtInThemes[0];
  const editable = !theme.builtIn;

  if (!editable) return (
    <div className="theme-lab-onboarding">
      <Copy size={22} />
      <h3>创建可编辑副本</h3>
      <p>内置主题保持只读。实验室会复制当前主题，并立即切换到副本进行编辑。</p>
      <button type="button" onClick={createEditableCopy}><Copy size={15} />复制并开始编辑</button>
    </div>
  );

  return (
    <div className="theme-lab">
      <div className="theme-lab-status"><div><small>正在编辑</small><strong>{theme.name}</strong></div><button type="button" onClick={resetActiveTheme}><RotateCcw size={14} />恢复内置主题</button></div>
      <div className="theme-lab-tabs" role="tablist" aria-label="实验室编辑模式">
        <button type="button" role="tab" aria-selected={section === "visual"} onClick={() => setSection("visual")}>可视化</button>
        <button type="button" role="tab" aria-selected={section === "source"} onClick={() => setSection("source")}>主题源码</button>
        <button type="button" role="tab" aria-selected={section === "css"} onClick={() => setSection("css")}>自定义 CSS</button>
        <button type="button" role="tab" aria-selected={section === "recovery"} onClick={() => setSection("recovery")}>恢复</button>
      </div>
      <Suspense fallback={<div className="theme-editor-loading">正在加载编辑器...</div>}>
        {section === "source" ? <ThemeSourceEditor theme={theme} /> : null}
        {section === "css" ? <CustomCssEditor theme={theme} /> : null}
      </Suspense>
      {section === "recovery" ? <ThemeRecovery theme={theme} /> : null}
      {section === "visual" ? <>
      <section className="theme-lab-section"><h3>组件变体</h3><div className="theme-lab-grid">{(Object.keys(VARIANT_OPTIONS) as Array<keyof ThemeDefinition["variants"]>).map((key) => (
        <label key={key}><span>{VARIANT_LABELS[key]}</span><select value={theme.variants[key]} onChange={(event) => updateVariant(key, event.target.value as never)}>{VARIANT_OPTIONS[key].map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
      ))}</div></section>
      <section className="theme-lab-section"><h3>页面布局</h3><div className="theme-lab-grid">
        <label><span>导航侧</span><select value={theme.layout.navigationSide} onChange={(event) => updateLayout("navigationSide", event.target.value as "left" | "right")}><option value="left">left</option><option value="right">right</option></select></label>
        <label><span>内容对齐</span><select value={theme.layout.contentAlignment} onChange={(event) => updateLayout("contentAlignment", event.target.value as "left" | "center")}><option value="left">left</option><option value="center">center</option></select></label>
        <label><span>导航宽度</span><input type="number" min="48" max="420" value={theme.layout.navigationWidth ?? 64} onChange={(event) => updateLayout("navigationWidth", event.target.valueAsNumber)} /></label>
        <label><span>内容最大宽度</span><input type="number" min="480" max="1800" value={theme.layout.contentMaxWidth ?? 1120} onChange={(event) => updateLayout("contentMaxWidth", event.target.valueAsNumber)} /></label>
        <label><span>提问栏最大宽度</span><input type="number" min="480" max="1200" value={theme.layout.composerMaxWidth ?? 760} onChange={(event) => updateLayout("composerMaxWidth", event.target.valueAsNumber)} /></label>
        <label className="theme-lab-checkbox"><input type="checkbox" checked={theme.layout.headerVisible} onChange={(event) => updateLayout("headerVisible", event.target.checked)} /><span>显示顶栏</span></label>
      </div></section>
      <section className="theme-lab-section"><h3>设计令牌</h3><TokenEditor /></section>
      </> : null}
    </div>
  );
}
