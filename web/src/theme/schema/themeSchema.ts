import { z } from "zod";
import { parse } from "../runtime/color";
import { themeTokenSchema } from "./tokenSchema";

const tokenOverridesSchema = z.object({
  color: themeTokenSchema.shape.color.partial().optional(),
  font: themeTokenSchema.shape.font.partial().optional(),
  radius: themeTokenSchema.shape.radius.partial().optional(),
  space: themeTokenSchema.shape.space.partial().optional(),
  size: themeTokenSchema.shape.size.partial().optional(),
  effect: themeTokenSchema.shape.effect.partial().optional(),
  motion: themeTokenSchema.shape.motion.partial().optional(),
});

export const themeModeSchema = z.enum(["light", "dark", "system"]);

export const appearancePreferencesSchema = z.object({
  mode: themeModeSchema,
  accentOverride: z.string().trim().min(1).refine((value) => parse(value) !== undefined, "Invalid accent color").nullable(),
  uiScale: z.number().min(0.9).max(1.15),
  contentScale: z.number().min(0.85).max(1.5),
  codeScale: z.number().min(0.8).max(1.35),
  density: z.enum(["compact", "comfortable", "spacious"]),
  contentWidth: z.union([z.enum(["narrow", "standard", "wide"]), z.number().min(480).max(1600)]),
  motion: z.enum(["reduced", "normal", "expressive"]),
});

export const themeDefinitionSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().trim().min(1).max(80).regex(/^[a-z0-9][a-z0-9-]*$/),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240),
  builtIn: z.boolean(),
  extends: z.string().trim().min(1).optional(),
  tokens: z.object({
    light: tokenOverridesSchema,
    dark: tokenOverridesSchema,
  }),
  variants: z.object({
    navigation: z.enum(["rail", "sidebar", "floating", "bottom"]),
    header: z.enum(["standard", "minimal", "hidden"]),
    content: z.enum(["document", "workspace", "wide"]),
    cards: z.enum(["flat", "outlined", "filled", "elevated"]),
    composer: z.enum(["docked", "floating", "minimal"]),
  }),
  layout: z.object({
    navigationSide: z.enum(["left", "right"]),
    navigationWidth: z.number().min(48).max(420).optional(),
    contentAlignment: z.enum(["left", "center"]),
    contentMaxWidth: z.number().min(480).max(1800).optional(),
    composerMaxWidth: z.number().min(480).max(1200).optional(),
    headerVisible: z.boolean(),
  }),
  customCss: z.string(),
  customCssEnabled: z.boolean(),
  customCssGlobal: z.boolean().default(false),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const themeStateSchema = z.object({
  schemaVersion: z.literal(1),
  activeThemeId: z.string().trim().min(1),
  preferences: appearancePreferencesSchema,
  customThemes: z.array(themeDefinitionSchema),
  history: z.array(z.object({
    id: z.string().min(1),
    themeId: z.string().min(1),
    createdAt: z.string().datetime(),
    definition: themeDefinitionSchema,
  })).max(20).default([]),
});
