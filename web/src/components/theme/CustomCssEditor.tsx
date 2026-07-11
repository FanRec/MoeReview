import CodeMirror from "@uiw/react-codemirror";
import { css } from "@codemirror/lang-css";
import { Check, Eraser, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { compileCustomCss } from "../../theme/runtime/customCss";
import { useThemeStore } from "../../theme/themeStore";
import type { ThemeDefinition } from "../../theme/types";

const SELECTORS = [
  '[data-theme-region="app"]', '[data-theme-region="navigation"]', '[data-theme-region="header"]',
  '[data-theme-region="learning-content"]', '[data-theme-region="composer"]', '[data-theme-region="context-panel"]',
  '[data-theme-component="markdown"]', '[data-theme-component="quiz-card"]', '[data-theme-component="quiz-option"]',
  '[data-theme-component="code-block"]', '[data-theme-component="session-list"]', '[data-theme-component="modal"]',
];

export function CustomCssEditor({ theme }: { theme: ThemeDefinition }) {
  const updateCustomCss = useThemeStore((state) => state.updateCustomCss);
  const clearCustomCss = useThemeStore((state) => state.clearCustomCss);
  const [draft, setDraft] = useState(theme.customCss);
  const [preview, setPreview] = useState(true);
  const [error, setError] = useState("");
  const global = theme.customCssGlobal ?? false;

  useEffect(() => { setDraft(theme.customCss); }, [theme.id, theme.customCss]);
  useEffect(() => {
    if (!preview) return undefined;
    const timer = window.setTimeout(() => {
      void compileCustomCss(draft, global).then(() => { setError(""); updateCustomCss({ customCss: draft, customCssEnabled: theme.customCssEnabled, customCssGlobal: global }); }).catch((reason) => setError(reason instanceof Error ? reason.message : "CSS 解析失败"));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, global, preview, theme.customCssEnabled, updateCustomCss]);

  return <div className="theme-code-editor">
    <div className="theme-css-options">
      <label><input type="checkbox" checked={theme.customCssEnabled} onChange={(event) => updateCustomCss({ customCss: draft, customCssEnabled: event.target.checked, customCssGlobal: global })} />启用自定义 CSS</label>
      <label><input type="checkbox" checked={preview} onChange={(event) => setPreview(event.target.checked)} />实时预览</label>
      <label><input type="checkbox" checked={global} onChange={(event) => updateCustomCss({ customCss: draft, customCssEnabled: theme.customCssEnabled, customCssGlobal: event.target.checked })} />全局 CSS</label>
    </div>
    {global ? <div className="theme-css-warning"><ShieldAlert size={17} /><div><strong>全局 CSS 不受主题根节点限制</strong><span>错误规则可能影响整个应用。主题设置面板仍保持隔离，可随时禁用。</span></div></div> : null}
    <div className="theme-editor-toolbar"><span>CSS 覆盖层</span><button type="button" onClick={() => { clearCustomCss(); setDraft(""); }}><Eraser size={14} />清空 CSS</button></div>
    <CodeMirror value={draft} height="420px" extensions={[css()]} onChange={setDraft} basicSetup={{ foldGutter: true, lineNumbers: true, autocompletion: true }} theme="dark" />
    {error ? <pre className="theme-editor-error" role="alert">{error}</pre> : null}
    <div className="theme-editor-footer"><span>{global ? "当前作用域：全局" : '默认作用域：[data-custom-theme-root="active"]'}</span><button type="button" onClick={() => updateCustomCss({ customCss: draft, customCssEnabled: theme.customCssEnabled, customCssGlobal: global })}><Check size={15} />应用 CSS</button></div>
    <details className="theme-selector-reference"><summary>稳定主题选择器</summary><div>{SELECTORS.map((selector) => <code key={selector}>{selector}</code>)}</div></details>
  </div>;
}
