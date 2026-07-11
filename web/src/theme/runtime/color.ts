import {
  formatHex,
  interpolate,
  modeHsl,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeRgb,
  parse,
  parseHex,
  parseHsl,
  parseHslLegacy,
  parseNamed,
  parseRgb,
  parseRgbLegacy,
  parseTransparent,
  useMode as registerMode,
  useParser as registerParser,
  wcagContrast,
} from "culori/fn";

registerMode(modeRgb);
registerMode(modeLrgb);
registerMode(modeHsl);
registerMode(modeOklab);
registerMode(modeOklch);
// Culori's current parser typings omit the valid `undefined` non-match result.
registerParser(parseHex as never);
registerParser(parseRgb as never);
registerParser(parseRgbLegacy as never);
registerParser(parseHsl as never);
registerParser(parseHslLegacy as never);
registerParser(parseNamed as never);
registerParser(parseTransparent as never);

export { formatHex, interpolate, parse, wcagContrast };
