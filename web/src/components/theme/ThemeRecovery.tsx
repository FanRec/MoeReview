import { AlertTriangle, Clipboard, Download, FileUp, Redo2, RotateCcw, ShieldCheck, Trash2, Undo2 } from "lucide-react";
import { parse, type ParseError } from "jsonc-parser";
import { useRef, useState } from "react";
import { useThemeStore } from "../../theme/themeStore";
import type { ThemeDefinition } from "../../theme/types";

function downloadTheme(theme: ThemeDefinition): void {
  const blob = new Blob([JSON.stringify(theme, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${theme.id}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ThemeRecovery({ theme }: { theme: ThemeDefinition }) {
  const history = useThemeStore((state) => state.history);
  const future = useThemeStore((state) => state.future);
  const safeMode = useThemeStore((state) => state.safeMode);
  const undoTheme = useThemeStore((state) => state.undoTheme);
  const redoTheme = useThemeStore((state) => state.redoTheme);
  const importTheme = useThemeStore((state) => state.importTheme);
  const restoreSnapshot = useThemeStore((state) => state.restoreSnapshot);
  const deleteActiveTheme = useThemeStore((state) => state.deleteActiveTheme);
  const resetActiveTheme = useThemeStore((state) => state.resetActiveTheme);
  const setSafeMode = useThemeStore((state) => state.setSafeMode);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  async function importFile(file: File): Promise<void> {
    const source = await file.text();
    const errors: ParseError[] = [];
    const value = parse(source, errors, { allowTrailingComma: true, disallowComments: false });
    if (errors.length) { setMessage(`JSONC 解析失败，错误位置 ${errors[0].offset}`); return; }
    const error = importTheme(value);
    setMessage(error ?? "主题已导入并切换");
  }

  return <div className="theme-recovery">
    <section><h3>撤销与重做</h3><div className="theme-recovery-actions"><button type="button" onClick={undoTheme} disabled={!history.length}><Undo2 size={15} />撤销</button><button type="button" onClick={redoTheme} disabled={!future.length}><Redo2 size={15} />重做</button></div></section>
    <section><h3>导入与导出</h3><div className="theme-recovery-actions"><button type="button" onClick={() => fileRef.current?.click()}><FileUp size={15} />导入 JSONC</button><button type="button" onClick={() => downloadTheme(theme)}><Download size={15} />导出</button><button type="button" onClick={() => void navigator.clipboard.writeText(JSON.stringify(theme, null, 2)).then(() => setMessage("主题源码已复制"))}><Clipboard size={15} />复制</button></div><input ref={fileRef} className="theme-file-input" type="file" accept=".json,.jsonc,application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.currentTarget.value = ""; }} /></section>
    <section><h3>有效快照</h3>{history.length ? <div className="theme-history-list">{history.slice().reverse().map((snapshot) => <button type="button" onClick={() => restoreSnapshot(snapshot.id)} key={snapshot.id}><span>{new Date(snapshot.createdAt).toLocaleTimeString()}</span><strong>{snapshot.definition.name}</strong><small>恢复</small></button>)}</div> : <p className="theme-recovery-empty">修改主题后会自动保留最近 20 个有效快照。</p>}</section>
    <section><h3>安全模式</h3><label className="theme-safe-mode"><input type="checkbox" checked={safeMode} onChange={(event) => setSafeMode(event.target.checked)} /><ShieldCheck size={17} /><span><strong>禁用自定义主题与 CSS</strong><small>配置会被保留，刷新后仍然生效。</small></span></label></section>
    <section className="theme-danger-zone"><h3><AlertTriangle size={15} />危险操作</h3><div className="theme-recovery-actions"><button type="button" onClick={resetActiveTheme}><RotateCcw size={15} />恢复内置主题</button><button type="button" onClick={deleteActiveTheme}><Trash2 size={15} />删除当前副本</button></div></section>
    {message ? <p className="theme-recovery-message" role="status">{message}</p> : null}
  </div>;
}
