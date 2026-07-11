import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { applyEdits, format, getLocation, parse, printParseErrorCode, type ParseError } from "jsonc-parser";
import { Braces, Check, RotateCcw, WandSparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useThemeStore } from "../../theme/themeStore";
import type { ThemeDefinition } from "../../theme/types";

function sourceFor(theme: ThemeDefinition): string { return JSON.stringify(theme, null, 2); }

function parseJsonc(source: string): { value?: unknown; error?: string } {
  const errors: ParseError[] = [];
  const value = parse(source, errors, { allowTrailingComma: true, disallowComments: false });
  if (!errors.length) return { value };
  const error = errors[0];
  const line = source.slice(0, error.offset).split("\n").length;
  const path = getLocation(source, error.offset).path.join(".") || "theme";
  return { error: `第 ${line} 行 · ${path}: ${printParseErrorCode(error.error)}` };
}

export function ThemeSourceEditor({ theme }: { theme: ThemeDefinition }) {
  const replaceActiveTheme = useThemeStore((state) => state.replaceActiveTheme);
  const [source, setSource] = useState(() => sourceFor(theme));
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(true);

  useEffect(() => { if (applied) setSource(sourceFor(theme)); }, [applied, theme]);

  function applySource(): void {
    const parsed = parseJsonc(source);
    if (parsed.error) { setError(parsed.error); return; }
    const validationError = replaceActiveTheme(parsed.value);
    if (validationError) { setError(validationError); return; }
    setError("");
    setApplied(true);
  }

  function formatSource(): void {
    const parsed = parseJsonc(source);
    if (parsed.error) { setError(parsed.error); return; }
    setSource(applyEdits(source, format(source, undefined, { insertSpaces: true, tabSize: 2, eol: "\n" })));
    setError("");
  }

  return <div className="theme-code-editor">
    <div className="theme-editor-toolbar"><span><Braces size={14} />JSONC 主题定义</span><div><button type="button" onClick={formatSource}><WandSparkles size={14} />格式化</button><button type="button" onClick={() => { setSource(sourceFor(theme)); setError(""); setApplied(true); }}><RotateCcw size={14} />恢复草稿</button></div></div>
    <CodeMirror value={source} height="520px" extensions={[json()]} onChange={(value) => { setSource(value); setApplied(false); }} basicSetup={{ foldGutter: true, lineNumbers: true, autocompletion: true }} theme="dark" />
    {error ? <pre className="theme-editor-error" role="alert">{error}</pre> : null}
    <div className="theme-editor-footer"><span>{applied ? "源码与可视化配置已同步" : "草稿尚未应用"}</span><button type="button" onClick={applySource}><Check size={15} />验证并应用</button></div>
  </div>;
}
