# MoeReview Quiz System Work Package

## Goal

Build a predictable quiz experience where users can answer, grade, review, retry, and archive mistakes without duplicated state or ambiguous scoring.

## Product Decisions

1. The user controls quiz mode in the frontend. The Agent may suggest a mode, but the UI must allow switching before meaningful answer state exists.
2. `sequential` means per-question practice with local feedback where possible. It does not create an Agent report per question.
3. `batch` means answer the full set first, then submit once for grading.
4. A result report belongs to one quiz attempt, not one question. Regrading creates a new attempt or a corrected result, not many independent result pages.
5. Objective feedback should appear on the question card after grading. The report page summarizes the set.
6. Wrong answers are keyed by quiz/question identity and must not duplicate on repeated submits.
7. Retry starts a new attempt or resets current visible state; it must not erase historical attempts.

## Data Contract

### Quiz

Required stable identity:

```ts
type Quiz = {
  id: string;
  title?: string;
  mode: "sequential" | "batch";
  questions: QuizQuestion[];
};
```

Legacy quiz payloads without `id` must be normalized by the frontend using the page id or a generated stable fallback.

### Question

```ts
type QuizQuestion = {
  id: string;
  number?: number;
  type: "choice" | "fill" | "short_answer" | "code";
  question: string;
  answer: unknown;
  options?: ChoiceOption[] | string[];
  explanation?: string;
  language?: string;
  test_cases?: unknown[];
  blanks?: FillBlank[];
  parts?: FillPart[];
};

type ChoiceOption = {
  id: string; // "A", "B", "C"...
  text: string;
  explanation?: string;
};

type FillBlank = {
  id: string;
  answer: string | string[];
};

type FillPart = string | {
  blankId: string;
  placeholder?: string;
};
```

Choice answers must be normalized to option ids. New Agent output should use `"A"`, `"B"`, `"C"` rather than `0`, `1`, `2`. Legacy numeric answers remain accepted.

### Attempt State

Frontend state tracks the current quiz attempt:

```ts
type QuestionGrade = {
  questionId: string;
  status: "unanswered" | "answered" | "graded" | "skipped" | "revealed";
  correct?: boolean;
  verdict?: "correct" | "partial" | "wrong" | "skipped";
  userAnswer?: unknown;
  correctAnswer?: unknown;
  explanation?: string;
  gradedAt?: number;
};
```

The first implementation may keep this state in the existing store. Persistence can follow once the behavior is stable.

## Grading Rules

### Choice

1. Convert selected option index to option id.
2. Convert correct answer to option id.
3. Compare ids.
4. After grading, show:
   - correct option in green;
   - selected wrong option in red;
   - neutral options muted;
   - option explanation only after answer reveal or grading.

### Fill

1. Empty answer is `skipped`, not ordinary wrong.
2. Single blank uses normalized string comparison.
3. Multi-blank support uses `blanks`.
4. Embedded blanks use `parts`; strings render as stem text and `{ blankId }` renders an input at that position.

### Short Answer

Frontend records answer and waits for Agent grading.

### Code

Frontend test cases may provide immediate execution feedback. Agent grading remains authoritative for final report.

## Submit Behavior

### Sequential

1. `Submit` grades the current question locally if it is `choice` or simple `fill`.
2. `Submit` on short answer/code saves current answer and moves forward.
3. The Agent receives answers only when the user finishes the set or clicks `Submit set`.
4. Repeated submit on an already graded objective question must not add duplicate wrong-answer records.

### Batch

1. `Submit all` sends the whole answer map.
2. Before submission, warn if unanswered questions exist.
3. Empty questions become `skipped` only after confirmation.
4. Local objective grading may mark cards immediately, but the final report comes from Agent `show_result`.

## Wrong Answer Rules

Wrong-answer records use a stable key:

```ts
wrongKey = `${quizId}:${questionId}`;
```

On wrong/skipped:

1. Insert if missing.
2. If present, update `lastWrongAt`, `wrongCount`, `userAnswer`, and `correctAnswer`.
3. If later correct, mark `resolvedAt` instead of deleting.

## Report Rules

1. `show_result` creates one result for one quiz attempt.
2. Result items must include `id`, `question`, `user_answer`, `correct_answer`, and a verdict or score.
3. When a result arrives, the frontend should apply the result back to matching question cards by `questionId`.
4. `correct_result` is for materially wrong published grading, not minor copy edits.

## Retry Rules

1. Retry question clears the visible answer and grade for that question only.
2. Retry set clears visible answers and grades for the current quiz attempt.
3. Retry wrong questions creates a filtered quiz attempt from wrong/skipped items.
4. Retry does not delete attempts or wrong-answer history.

## Implementation Plan

### Phase 1: Stabilize Current Behavior

1. Normalize choice options and answers to ids in `web/src/utils/judge.ts`.
2. Make `ChoiceQuestion` read/write option ids while accepting legacy numeric answers.
3. Add graded visual state for choice options.
4. Prevent duplicate wrong-answer insertion in sequential mode.
5. Treat empty current answer as skipped with a confirmation path instead of silent wrong.

### Phase 2: Align Batch and Result Flow

1. Add unanswered warning before `finishAll`.
2. Apply `show_result` items back to quiz question grade state.
3. Persist wrong answers from result without duplicates.
4. Keep report as one page per quiz attempt.

### Phase 3: User Controls and Retry

1. Add mode switch before answers exist.
2. Add retry question and retry set actions.
3. Add optional option-level explanations after grading/reveal.
4. Add embedded fill blanks after the base flow is stable.

## Acceptance Criteria

1. Choice questions grade correctly whether the Agent uses `"A"` or `0`.
2. Sequential repeated submit does not duplicate wrong-answer records.
3. Batch submission warns about unanswered questions and can mark them as skipped.
4. A graded choice card clearly shows selected wrong and correct options.
5. `show_result` still renders one coherent report for the whole quiz.
6. Existing quiz payloads continue to render.
7. Fill questions support both legacy single input and embedded multi-blank inputs.
8. Result pages offer retry wrong questions and retry whole set actions.

## Completion Status

Implemented in this package:

- Choice option id normalization with legacy numeric compatibility.
- Sequential and batch mode switching in the frontend.
- Local objective grading for sequential choice/fill questions.
- Result-to-question grade synchronization for Agent reports.
- Deduplicated wrong-answer records with `wrongCount`, `lastWrongAt`, and `resolvedAt`.
- Per-question visible grade state and attempt history.
- Retry current question, retry whole quiz, retry wrong questions, and wrong-answer redo navigation.
- View-answer behavior separated from "I don't know".
- Short-answer textarea Enter behavior: Enter inserts newline; Ctrl/Cmd+Enter submits.
- Option-level explanations after grading/reveal.
- Embedded multi-blank fill rendering and grading.
