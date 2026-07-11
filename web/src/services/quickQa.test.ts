import { beforeEach, describe, expect, it } from "vitest";
import { buildChatRequestBody, buildQuickQaSystemPrompt, loadQuickQaConfig, saveQuickQaConfig } from "./quickQa";

describe("quickQa thinking configuration", () => {
  beforeEach(() => localStorage.clear());

  it("migrates old configurations with thinking disabled", () => {
    localStorage.setItem("examforge-quick-qa-config", JSON.stringify({
      baseUrl: "https://example.com/v1",
      apiKey: "key",
      model: "model",
    }));

    expect(loadQuickQaConfig()).toMatchObject({
      thinkingEnabled: false,
      thinkingEffort: "medium",
    });
  });

  it("persists thinking preferences", () => {
    saveQuickQaConfig({
      baseUrl: "https://example.com/v1",
      apiKey: "key",
      model: "model",
      thinkingEnabled: true,
      thinkingEffort: "high",
    });

    expect(loadQuickQaConfig()).toMatchObject({
      thinkingEnabled: true,
      thinkingEffort: "high",
    });
  });

  it("only sends reasoning_effort when thinking is enabled", () => {
    const messages = [{ role: "user" as const, content: "hello" }];
    const base = { baseUrl: "https://example.com/v1", apiKey: "key", model: "model" };

    expect(buildChatRequestBody(base, messages, true)).not.toHaveProperty("reasoning_effort");
    expect(buildChatRequestBody({ ...base, thinkingEnabled: true, thinkingEffort: "low" }, messages, true))
      .toHaveProperty("reasoning_effort", "low");
  });

  it("enforces Markdown math delimiters without dropping the custom prompt", () => {
    const prompt = buildQuickQaSystemPrompt("回答要简洁");

    expect(prompt).toContain("$...$");
    expect(prompt).toContain("$$...$$");
    expect(prompt).toContain("也支持 \\(...\\) 和 \\[...\\]");
    expect(prompt).toContain("回答要简洁");
  });
});
