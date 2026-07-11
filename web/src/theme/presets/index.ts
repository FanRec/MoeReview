import { academicTheme } from "./academic";
import { inkNightTheme } from "./inkNight";
import { nativeMinimalTheme } from "./nativeMinimal";
import { paperStudyTheme } from "./paperStudy";
import { swissGridTheme } from "./swissGrid";
import { terminalTheme } from "./terminal";
import { themeDefinitionSchema } from "../schema/themeSchema";

export const builtInThemes = [
  nativeMinimalTheme,
  paperStudyTheme,
  inkNightTheme,
  academicTheme,
  terminalTheme,
  swissGridTheme,
] as const;

for (const theme of builtInThemes) themeDefinitionSchema.parse(theme);

export { nativeMinimalTheme } from "./nativeMinimal";
