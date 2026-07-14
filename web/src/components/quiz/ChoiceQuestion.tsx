import type { CSSProperties } from "react";
import type { QuizQuestion } from "../../types";
import { normalizeChoiceAnswer, normalizeChoiceOptions } from "../../utils/judge";

interface ChoiceQuestionProps {
  question: QuizQuestion;
  selectedValue: unknown;
  correctAnswer?: unknown;
  showResult?: boolean;
  showExplanations?: boolean;
  onSelect: (optionId: string) => void;
  disabled?: boolean;
}

export function ChoiceQuestion({
  question,
  selectedValue,
  correctAnswer,
  showResult = false,
  showExplanations = false,
  onSelect,
  disabled = false,
}: ChoiceQuestionProps) {
  const options = normalizeChoiceOptions(question.options);
  const selectedId = normalizeChoiceAnswer(selectedValue, question.options);
  const correctId = normalizeChoiceAnswer(correctAnswer ?? question.answer, question.options);

  return (
    <div className="q-choice">
      <p className="q-text">{question.question}</p>
      <ul className="q-options">
        {options.map((option, index) => {
          const selected = selectedId === option.id;
          const correct = showResult && correctId === option.id;
          const wrongSelected = showResult && selected && correctId !== option.id;
          const className = [
            "q-option",
            selected ? "selected" : "",
            correct ? "is-correct" : "",
            wrongSelected ? "is-wrong" : "",
            showResult && !correct && !wrongSelected ? "is-muted" : "",
          ].filter(Boolean).join(" ");

          return (
            <li key={option.id ?? index} style={{ "--i": index } as CSSProperties}>
              <button
                type="button"
                className={className}
                data-theme-component="quiz-option"
                onClick={() => option.id && onSelect(option.id)}
                disabled={disabled}
                aria-pressed={selected}
              >
                <span className="q-option-label">{option.id}</span>
                <span className="q-option-text">{option.text}</span>
              </button>
              {showExplanations && option.explanation ? (
                <p className="q-option-explanation">{option.explanation}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
