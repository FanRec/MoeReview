import { Check, RotateCcw, Settings, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { builtInThemes } from "../../theme/presets";
import { useThemeStore } from "../../theme/themeStore";
import type { AppearancePreferences, Density, MotionLevel, ThemeMode } from "../../theme/types";
import { ThemeLab } from "./ThemeLab";

interface ThemeSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
}

const MODE_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: "system", label: "跟随系统" },
  { value: "light", label: "浅色" },
  { value: "dark", label: "深色" },
];

const DENSITY_OPTIONS: Array<{ value: Density; label: string }> = [
  { value: "compact", label: "紧凑" },
  { value: "comfortable", label: "标准" },
  { value: "spacious", label: "宽松" },
];

const MOTION_OPTIONS: Array<{ value: MotionLevel; label: string }> = [
  { value: "reduced", label: "减少" },
  { value: "normal", label: "标准" },
  { value: "expressive", label: "增强" },
];

const WIDTH_OPTIONS: Array<{ value: AppearancePreferences["contentWidth"]; label: string }> = [
  { value: "narrow", label: "窄" },
  { value: "standard", label: "标准" },
  { value: "wide", label: "宽" },
];

const ACCENT_OPTIONS = ["#2f67d8", "#137d76", "#7757bf", "#c5443c", "#a66316"];

function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="theme-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          className={value === option.value ? "active" : ""}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          key={option.value}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ScaleControl({
  id,
  label,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="theme-scale-control" htmlFor={id}>
      <span>{label}</span>
      <output htmlFor={id}>{Math.round(value * 100)}%</output>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step="0.05"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function ThemeSettingsDrawer({ open, onClose }: ThemeSettingsDrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const [activeTab, setActiveTab] = useState<"quick" | "lab">("quick");
  const activeThemeId = useThemeStore((state) => state.activeThemeId);
  const preferences = useThemeStore((state) => state.preferences);
  const setActiveTheme = useThemeStore((state) => state.setActiveTheme);
  const updatePreferences = useThemeStore((state) => state.updatePreferences);
  const resetPreferences = useThemeStore((state) => state.resetPreferences);

  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  return (
    <div className={`theme-settings-layer${open ? " open" : ""}`} data-theme-settings-isolated="true" aria-hidden={!open}>
      <button className="theme-settings-scrim" type="button" onClick={onClose} aria-label="关闭主题设置" />
      <aside
        className="theme-settings-drawer"
        data-theme-component="modal"
        aria-label="主题设置"
        tabIndex={-1}
        ref={panelRef}
      >
        <header className="theme-settings-head">
          <div>
            <span>外观</span>
            <h2>主题设置</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭主题设置" title="关闭">
            <X size={18} />
          </button>
        </header>

        <div className="theme-settings-tabs" role="tablist" aria-label="主题设置模式">
          <button type="button" role="tab" aria-selected={activeTab === "quick"} onClick={() => setActiveTab("quick")}>快速</button>
          <button type="button" role="tab" aria-selected={activeTab === "lab"} onClick={() => setActiveTab("lab")}>实验室</button>
        </div>

        <div className="theme-settings-body" role="tabpanel">
          {activeTab === "lab" ? <ThemeLab /> : <>
            <section className="theme-settings-section">
              <h3>主题预设</h3>
              <div className="theme-preset-list">
                {builtInThemes.map((theme) => (
                  <button
                    type="button"
                    className={`theme-preset${activeThemeId === theme.id ? " active" : ""}`}
                    onClick={() => setActiveTheme(theme.id)}
                    aria-pressed={activeThemeId === theme.id}
                    key={theme.id}
                  >
                    <span className="theme-preset-preview" aria-hidden="true">
                      <img src={`${import.meta.env.BASE_URL}theme-previews/${theme.id}.png`} alt="" loading="lazy" />
                    </span>
                    <span><strong>{theme.name}</strong><small>{theme.description}</small></span>
                    {activeThemeId === theme.id ? <Check size={16} /> : null}
                  </button>
                ))}
              </div>
            </section>

            <section className="theme-settings-section">
              <h3>明暗模式</h3>
              <SegmentedControl label="明暗模式" value={preferences.mode} options={MODE_OPTIONS} onChange={(mode) => updatePreferences({ mode })} />
            </section>

            <section className="theme-settings-section">
              <h3>强调色</h3>
              <div className="theme-accent-row" role="group" aria-label="强调色">
                <button
                  type="button"
                  className={preferences.accentOverride === null ? "active theme-accent-native" : "theme-accent-native"}
                  onClick={() => updatePreferences({ accentOverride: null })}
                  aria-label="使用主题原生强调色"
                  aria-pressed={preferences.accentOverride === null}
                >
                  <Settings size={15} />
                </button>
                {ACCENT_OPTIONS.map((color) => (
                  <button
                    type="button"
                    className={preferences.accentOverride === color ? "active" : ""}
                    style={{ backgroundColor: color }}
                    onClick={() => updatePreferences({ accentOverride: color })}
                    aria-label={`强调色 ${color}`}
                    aria-pressed={preferences.accentOverride === color}
                    key={color}
                  />
                ))}
                <label className="theme-accent-custom" title="自定义强调色">
                  <input
                    type="color"
                    value={preferences.accentOverride ?? ACCENT_OPTIONS[0]}
                    onChange={(event) => updatePreferences({ accentOverride: event.target.value })}
                    aria-label="自定义强调色"
                  />
                </label>
              </div>
            </section>

            <section className="theme-settings-section">
              <h3>字号</h3>
              <ScaleControl id="theme-ui-scale" label="界面文字" value={preferences.uiScale} min={0.9} max={1.15} onChange={(uiScale) => updatePreferences({ uiScale })} />
              <ScaleControl id="theme-content-scale" label="学习内容" value={preferences.contentScale} min={0.85} max={1.5} onChange={(contentScale) => updatePreferences({ contentScale })} />
              <ScaleControl id="theme-code-scale" label="代码文字" value={preferences.codeScale} min={0.8} max={1.35} onChange={(codeScale) => updatePreferences({ codeScale })} />
            </section>

            <section className="theme-settings-section">
              <h3>界面密度</h3>
              <SegmentedControl label="界面密度" value={preferences.density} options={DENSITY_OPTIONS} onChange={(density) => updatePreferences({ density })} />
            </section>

            <section className="theme-settings-section">
              <h3>学习内容宽度</h3>
              <SegmentedControl
                label="学习内容宽度"
                value={typeof preferences.contentWidth === "number" ? "standard" : preferences.contentWidth}
                options={WIDTH_OPTIONS as Array<{ value: "narrow" | "standard" | "wide"; label: string }>}
                onChange={(contentWidth) => updatePreferences({ contentWidth })}
              />
              <label className="theme-width-custom">
                <span>自定义宽度</span>
                <input
                  type="number"
                  min="480"
                  max="1600"
                  step="20"
                  value={typeof preferences.contentWidth === "number" ? preferences.contentWidth : ""}
                  placeholder="px"
                  onChange={(event) => {
                    const value = event.target.valueAsNumber;
                    if (Number.isFinite(value)) updatePreferences({ contentWidth: value });
                  }}
                />
              </label>
            </section>

            <section className="theme-settings-section">
              <h3>动效</h3>
              <SegmentedControl label="动效" value={preferences.motion} options={MOTION_OPTIONS} onChange={(motion) => updatePreferences({ motion })} />
            </section>

            <button type="button" className="theme-reset-button" onClick={resetPreferences}>
              <RotateCcw size={15} />
              恢复快速设置默认值
            </button>
          </>}
        </div>
      </aside>
    </div>
  );
}
