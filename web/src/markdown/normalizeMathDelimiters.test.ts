import { describe, expect, it } from "vitest";
import { normalizeMathDelimiters } from "./normalizeMathDelimiters";

describe("normalizeMathDelimiters", () => {
  it("supports MathJax-style inline and block delimiters", () => {
    const source = String.raw`行内公式：\(E = mc^2\)。

\[
\text{SNR}_{\text{线性}} = 10^{\frac{10}{10}}
\]`;

    const normalized = normalizeMathDelimiters(source);
    expect(normalized).toContain("$E = mc^2$");
    expect(normalized).toContain("$$\n\\text{SNR}_{\\text{线性}} = 10^{\\frac{10}{10}}\n$$");
  });

  it("preserves fenced and inline code", () => {
    const source = [
      String.raw`示例：\`\(x\)\``,
      "",
      "```markdown",
      String.raw`\[y\]`,
      "```",
    ].join("\n");

    expect(normalizeMathDelimiters(source)).toBe(source);
  });

  it("leaves unmatched and escaped delimiters unchanged", () => {
    const source = String.raw`未闭合 \(x，以及字面量 \\[x\\]`;
    expect(normalizeMathDelimiters(source)).toBe(source);
  });
});
