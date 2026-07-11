import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { TOKEN_VARIABLES } from "../../theme/runtime/applyTheme";
import { validateThemeToken, type ThemeTokens } from "../../theme/schema/tokenSchema";
import { useThemeStore } from "../../theme/themeStore";

const GROUP_LABELS: Record<keyof ThemeTokens, string> = {
  color: "颜色", font: "排版", radius: "圆角", space: "间距", size: "尺寸", effect: "阴影与材质", motion: "动效参数",
};

function currentCssValue(group: keyof ThemeTokens, key: string): string {
  const variable = (TOKEN_VARIABLES[group] as Record<string, string>)[key];
  return variable ? getComputedStyle(document.documentElement).getPropertyValue(variable).trim() : "";
}

function TokenField({ group, tokenKey }: { group: keyof ThemeTokens; tokenKey: string }) {
  const activeThemeId = useThemeStore((state) => state.activeThemeId);
  const resolvedMode = useThemeStore((state) => state.resolvedMode);
  const customThemes = useThemeStore((state) => state.customThemes);
  const updateToken = useThemeStore((state) => state.updateToken);
  const resetToken = useThemeStore((state) => state.resetToken);
  const active = customThemes.find((theme) => theme.id === activeThemeId);
  const stored = (active?.tokens[resolvedMode][group] as Record<string, unknown> | undefined)?.[tokenKey];
  const displayed = stored ?? currentCssValue(group, tokenKey);
  const [draft, setDraft] = useState(String(displayed));
  const [error, setError] = useState("");
  const isNumeric = typeof displayed === "number";
  const isColor = group === "color" && /^#[0-9a-f]{6}$/i.test(String(displayed));

  useEffect(() => { setDraft(String(displayed)); }, [displayed]);

  function validateDraft(value: string): boolean {
    const candidate = isNumeric ? Number(value) : value.trim();
    const result = validateThemeToken(group, tokenKey as never, candidate);
    setError(result.success ? "" : result.message);
    return result.success;
  }

  function commit(): void {
    const candidate = isNumeric ? Number(draft) : draft.trim();
    const result = validateThemeToken(group, tokenKey as never, candidate);
    if (!result.success) { setError(result.message); return; }
    setError("");
    updateToken(group, tokenKey, result.data as string | number);
  }

  return (
    <div className={`theme-token-field${error ? " invalid" : ""}`}>
      <label htmlFor={`token-${group}-${tokenKey}`}><span>{tokenKey}</span><code>{(TOKEN_VARIABLES[group] as Record<string, string>)[tokenKey]}</code></label>
      <div className="theme-token-input-row">
        {isColor ? <input type="color" value={draft} aria-label={`${tokenKey} 颜色`} onChange={(event) => { setDraft(event.target.value); updateToken(group, tokenKey, event.target.value); }} /> : null}
        <input id={`token-${group}-${tokenKey}`} type={isNumeric ? "number" : "text"} value={draft} onChange={(event) => { setDraft(event.target.value); validateDraft(event.target.value); }} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} aria-invalid={Boolean(error)} />
        <button type="button" onClick={() => { resetToken(group, tokenKey); setError(""); }} title="恢复此项" aria-label={`恢复 ${tokenKey}`}><RotateCcw size={14} /></button>
      </div>
      {error ? <small role="alert">{error}</small> : null}
    </div>
  );
}

export function TokenEditor() {
  const resetTokenGroup = useThemeStore((state) => state.resetTokenGroup);
  return <div className="theme-token-groups">{(Object.keys(TOKEN_VARIABLES) as Array<keyof ThemeTokens>).map((group, index) => (
    <details className="theme-token-group" open={index === 0} key={group}>
      <summary><span>{GROUP_LABELS[group]}</span><small>{Object.keys(TOKEN_VARIABLES[group]).length} 项</small></summary>
      <div className="theme-token-group-head"><span>编辑当前明暗模式的令牌</span><button type="button" onClick={() => resetTokenGroup(group)}><RotateCcw size={13} />恢复整组</button></div>
      <div className="theme-token-fields">{Object.keys(TOKEN_VARIABLES[group]).map((key) => <TokenField group={group} tokenKey={key} key={`${group}-${key}`} />)}</div>
    </details>
  ))}</div>;
}
