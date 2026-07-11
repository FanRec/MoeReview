import { describe, expect, it } from "vitest";
import { compileCustomCss } from "../runtime/customCss";

describe("custom CSS compilation", () => {
  it("scopes normal rules while preserving conditional rules and keyframes", async () => {
    const result = await compileCustomCss(`
      * { display: none; }
      @media (min-width: 1px) { .topbar { opacity: .8; } }
      @supports (display: grid) { .app-main { display: grid; } }
      @keyframes pulse { from { opacity: 0 } to { opacity: 1 } }
    `, false);
    expect(result).toContain('[data-custom-theme-root="active"] *');
    expect(result).toContain('@media (min-width: 1px)');
    expect(result).toContain('[data-custom-theme-root="active"] .topbar');
    expect(result).toContain('@keyframes pulse');
    expect(result).not.toContain('[data-custom-theme-root="active"] from');
  });

  it("protects the settings surface in global mode", async () => {
    const result = await compileCustomCss("* { display: none } body { opacity: 0 }", true);
    expect(result).toContain('[data-theme-settings-isolated="true"]');
    expect(result).toContain(":has(");
  });
});
