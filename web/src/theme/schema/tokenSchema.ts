import { z } from "zod";
import { parse } from "culori";

const cssValue = z.string().trim().min(1);
const cssColor = cssValue.refine((value) => parse(value) !== undefined, "无效的 CSS 颜色");
const positiveCssLength = z.string().trim().regex(/^\d+(?:\.\d+)?(?:px|rem|em|ch|%)$/);
const cssNumber = z.number().finite().positive();

export const themeTokenSchema = z.object({
  color: z.object({
    page: cssColor,
    pageSecondary: cssColor,
    surface: cssColor,
    surfaceMuted: cssColor,
    surfaceRaised: cssColor,
    surfaceTranslucent: cssColor,
    overlay: cssColor,
    navigation: cssColor,
    navigationText: cssColor,
    text: cssColor,
    textSecondary: cssColor,
    textTertiary: cssColor,
    textInverse: cssColor,
    border: cssColor,
    borderStrong: cssColor,
    accent: cssColor,
    accentHover: cssColor,
    accentSoft: cssColor,
    accentSofter: cssColor,
    focus: cssColor,
    success: cssColor,
    successSoft: cssColor,
    warning: cssColor,
    warningSoft: cssColor,
    danger: cssColor,
    dangerSoft: cssColor,
    info: cssColor,
    infoSoft: cssColor,
    selection: cssColor,
    codeBackground: cssColor,
    codeText: cssColor,
    codeMuted: cssColor,
  }),
  font: z.object({
    ui: cssValue,
    content: cssValue,
    heading: cssValue,
    code: cssValue,
    weightRegular: cssNumber,
    weightMedium: cssNumber,
    weightStrong: cssNumber,
    lineHeightUi: cssNumber,
    lineHeightContent: cssNumber,
    headingScale: cssNumber,
    uiScale: cssNumber,
    contentScale: cssNumber,
    codeScale: cssNumber,
  }),
  radius: z.object({
    control: positiveCssLength,
    card: positiveCssLength,
    panel: positiveCssLength,
    overlay: positiveCssLength,
    full: positiveCssLength,
  }),
  space: z.object({
    scale: cssNumber,
    xs: positiveCssLength,
    sm: positiveCssLength,
    md: positiveCssLength,
    lg: positiveCssLength,
    xl: positiveCssLength,
  }),
  size: z.object({
    controlHeight: positiveCssLength,
    headerHeight: positiveCssLength,
    navigationWidth: positiveCssLength,
    contentMaxWidth: positiveCssLength,
    proseMaxWidth: positiveCssLength,
    composerMaxWidth: positiveCssLength,
  }),
  effect: z.object({
    borderWidth: positiveCssLength,
    shadowCard: cssValue,
    shadowFloating: cssValue,
    shadowOverlay: cssValue,
    shadowComposer: cssValue,
    focusRing: cssValue,
    blurSurface: cssValue,
    surfaceOpacity: z.number().min(0).max(1),
    backgroundImage: cssValue,
    backgroundOverlay: cssValue,
  }),
  motion: z.object({
    durationFast: cssValue,
    durationNormal: cssValue,
    durationSlow: cssValue,
    durationSlower: cssValue,
    easingStandard: cssValue,
    easingExpressive: cssValue,
    easingSpring: cssValue,
  }),
});

export type ThemeTokens = z.infer<typeof themeTokenSchema>;
export type ThemeTokenOverrides = {
  [Group in keyof ThemeTokens]?: Partial<ThemeTokens[Group]>;
};

export function validateThemeToken<Group extends keyof ThemeTokens>(
  group: Group,
  key: keyof ThemeTokens[Group],
  value: unknown,
): { success: true; data: ThemeTokens[Group][keyof ThemeTokens[Group]] } | { success: false; message: string } {
  const groupSchema = themeTokenSchema.shape[group] as z.ZodObject<z.ZodRawShape>;
  const fieldSchema = groupSchema.shape[String(key)] as z.ZodType | undefined;
  if (!fieldSchema) return { success: false, message: "未知主题字段" };
  const result = fieldSchema.safeParse(value);
  if (result.success) return { success: true, data: result.data as ThemeTokens[Group][keyof ThemeTokens[Group]] };
  return { success: false, message: result.error.issues[0]?.message ?? "值不符合字段要求" };
}
