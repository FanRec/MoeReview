import type { ChoiceOption, FillBlank } from "../types";

export function choiceOptionId(index: number): string {
  return String.fromCharCode(65 + index);
}

export function normalizeChoiceOptions(options?: Array<ChoiceOption | string>): ChoiceOption[] {
  return (options ?? []).map((option, index) => {
    if (typeof option === "string") return { id: choiceOptionId(index), text: option };
    return {
      ...option,
      id: option.id ?? choiceOptionId(index),
      text: String(option.text ?? ""),
    };
  });
}

export function normalizeChoiceAnswer(answer: unknown, options?: Array<ChoiceOption | string>): string | null {
  const normalizedOptions = normalizeChoiceOptions(options);

  if (typeof answer === "number" && Number.isInteger(answer)) {
    return normalizedOptions[answer]?.id ?? choiceOptionId(answer);
  }

  if (typeof answer === "string") {
    const trimmed = answer.trim();
    if (!trimmed) return null;

    if (/^\d+$/.test(trimmed)) {
      const index = Number(trimmed);
      return normalizedOptions[index]?.id ?? choiceOptionId(index);
    }

    const byId = normalizedOptions.find((option) => option.id?.toLowerCase() === trimmed.toLowerCase());
    if (byId?.id) return byId.id;

    const byText = normalizedOptions.find((option) => option.text.trim().toLowerCase() === trimmed.toLowerCase());
    if (byText?.id) return byText.id;

    return trimmed.toUpperCase();
  }

  return null;
}

export function isBlankAnswer(answer: unknown): boolean {
  if (answer === undefined || answer === null) return true;
  if (typeof answer === "string") return answer.trim().length === 0;
  if (Array.isArray(answer)) return answer.every((value) => isBlankAnswer(value));
  if (typeof answer === "object") return Object.values(answer as Record<string, unknown>).every((value) => isBlankAnswer(value));
  return false;
}

export function judgeChoice(userAnswer: unknown, correctAnswer: unknown): boolean {
  return normalizeChoiceAnswer(userAnswer) === normalizeChoiceAnswer(correctAnswer);
}

export function judgeChoiceWithOptions(
  userAnswer: unknown,
  correctAnswer: unknown,
  options?: Array<ChoiceOption | string>,
): boolean {
  const normalizedUserAnswer = normalizeChoiceAnswer(userAnswer, options);
  const normalizedCorrectAnswer = normalizeChoiceAnswer(correctAnswer, options);
  return Boolean(normalizedUserAnswer && normalizedCorrectAnswer && normalizedUserAnswer === normalizedCorrectAnswer);
}

function normalizedFillValue(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function matchesFillAnswer(userValue: unknown, correctValue: unknown): boolean {
  if (Array.isArray(correctValue)) {
    return correctValue.some((candidate) => normalizedFillValue(userValue) === normalizedFillValue(candidate));
  }
  return normalizedFillValue(userValue) === normalizedFillValue(correctValue);
}

export function judgeFill(userAnswer: unknown, correctAnswer: unknown, blanks?: FillBlank[]): boolean {
  if (blanks?.length) {
    if (!userAnswer || typeof userAnswer !== "object" || Array.isArray(userAnswer)) return false;
    const answers = userAnswer as Record<string, unknown>;
    return blanks.every((blank) => matchesFillAnswer(answers[blank.id], blank.answer));
  }

  if (Array.isArray(correctAnswer)) {
    if (!Array.isArray(userAnswer) || userAnswer.length !== correctAnswer.length) return false;
    return correctAnswer.every((answer, index) => matchesFillAnswer(userAnswer[index], answer));
  }

  return matchesFillAnswer(userAnswer, correctAnswer);
}

export function formatAnswer(
  type: "choice" | "fill" | "short_answer" | "code",
  answer: unknown,
  options?: Array<ChoiceOption | string>,
): string {
  if (answer === undefined || answer === null) return "";
  if (type === "choice") {
    const normalizedOptions = normalizeChoiceOptions(options);
    const id = normalizeChoiceAnswer(answer, options);
    const option = normalizedOptions.find((candidate) => candidate.id === id);
    return option ? `${option.id}. ${option.text}` : `Option ${id ?? String(answer)}`;
  }
  if (typeof answer === "object") {
    try {
      return JSON.stringify(answer);
    } catch {
      return String(answer);
    }
  }
  return String(answer);
}

export function formatQuestionContext(question: {
  type: "choice" | "fill" | "short_answer" | "code";
  question: string;
  options?: Array<ChoiceOption | string>;
  language?: string;
}): string {
  const labels = {
    choice: "choice",
    fill: "fill",
    short_answer: "short answer",
    code: "code",
  } as const;
  const lines = [`Type: ${labels[question.type]}`, `Question: ${question.question}`];
  if (question.type === "choice" && question.options?.length) {
    lines.push("Options:");
    normalizeChoiceOptions(question.options).forEach((option) => lines.push(`${option.id}. ${option.text}`));
  }
  if (question.type === "code" && question.language) lines.push(`Language: ${question.language}`);
  return lines.join("\n");
}
