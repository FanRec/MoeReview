import postcss from "postcss";
import prefixSelector from "postcss-prefix-selector";
import safeParser from "postcss-safe-parser";

const STYLE_ID = "moereview-custom-theme-css";
const THEME_ROOT = '[data-custom-theme-root="active"]';
const SETTINGS_ROOT = '[data-theme-settings-isolated="true"]';
let applicationSequence = 0;

function scopedSelector(prefix: string, selector: string, prefixedSelector: string): string {
  const trimmed = selector.trim();
  if (trimmed === ":root" || trimmed === "html" || trimmed === "body") return prefix;
  return prefixedSelector;
}

export async function compileCustomCss(css: string, global: boolean): Promise<string> {
  if (!css.trim()) return "";
  const plugins = global
    ? [prefixSelector({
        prefix: "",
        transform: (_prefix, selector) => `:is(${selector}):not(${SETTINGS_ROOT}, ${SETTINGS_ROOT} *, :has(${SETTINGS_ROOT}))`,
      })]
    : [prefixSelector({ prefix: THEME_ROOT, transform: scopedSelector })];
  const result = await postcss(plugins).process(css, { from: undefined, parser: safeParser });
  return result.css;
}

export async function applyCustomCss(css: string, enabled: boolean, global: boolean): Promise<void> {
  if (typeof document === "undefined") return;
  const sequence = ++applicationSequence;
  const compiled = enabled ? await compileCustomCss(css, global) : "";
  if (sequence !== applicationSequence) return;
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.append(style);
  }
  style.textContent = compiled;
}

export function disableCustomCss(): void {
  applicationSequence += 1;
  document.getElementById(STYLE_ID)?.remove();
}
