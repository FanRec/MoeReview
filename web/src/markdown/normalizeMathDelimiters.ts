function countRun(content: string, start: number, character: string): number {
  let end = start;
  while (content[end] === character) end += 1;
  return end - start;
}

function isLineStart(content: string, index: number): boolean {
  if (index === 0) return true;
  const lineStart = content.lastIndexOf("\n", index - 1) + 1;
  return /^ {0,3}$/.test(content.slice(lineStart, index));
}

function findClosingDelimiter(content: string, start: number, close: string): number {
  let index = start;
  while (index < content.length) {
    const found = content.indexOf(close, index);
    if (found < 0) return -1;
    if (content[found - 1] !== "\\") return found;
    index = found + close.length;
  }
  return -1;
}

/**
 * Converts MathJax-style delimiters into remark-math syntax. Code fences and
 * inline code are copied verbatim so examples are never interpreted as math.
 */
export function normalizeMathDelimiters(content: string): string {
  let result = "";
  let index = 0;
  let fence: { character: string; length: number } | null = null;

  while (index < content.length) {
    const character = content[index];

    if ((character === "`" || character === "~") && isLineStart(content, index)) {
      const length = countRun(content, index, character);
      if (length >= 3 && (!fence || (fence.character === character && length >= fence.length))) {
        fence = fence ? null : { character, length };
      }
      result += content.slice(index, index + length);
      index += length;
      continue;
    }

    if (fence) {
      result += character;
      index += 1;
      continue;
    }

    if (character === "`") {
      const length = countRun(content, index, "`");
      const delimiter = "`".repeat(length);
      const closeIndex = content.indexOf(delimiter, index + length);
      if (closeIndex >= 0) {
        const end = closeIndex + length;
        result += content.slice(index, end);
        index = end;
        continue;
      }
    }

    const isUnescapedBackslash = character === "\\" && content[index - 1] !== "\\";
    if (isUnescapedBackslash && (content[index + 1] === "[" || content[index + 1] === "(")) {
      const block = content[index + 1] === "[";
      const close = block ? "\\]" : "\\)";
      const closeIndex = findClosingDelimiter(content, index + 2, close);
      if (closeIndex >= 0) {
        const expression = content.slice(index + 2, closeIndex).trim();
        result += block ? `\n$$\n${expression}\n$$\n` : `$${expression}$`;
        index = closeIndex + close.length;
        continue;
      }
    }

    result += character;
    index += 1;
  }

  return result;
}
