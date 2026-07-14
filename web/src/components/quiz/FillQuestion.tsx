import type { QuizQuestion } from "../../types";

interface FillQuestionProps {
  question: QuizQuestion;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
}

function getBlankValue(value: unknown, id: string): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const raw = (value as Record<string, unknown>)[id];
  return typeof raw === "string" ? raw : "";
}

function setBlankValue(value: unknown, id: string, nextValue: string): Record<string, string> {
  const prev = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const next: Record<string, string> = {};
  for (const [key, raw] of Object.entries(prev)) {
    if (typeof raw === "string") next[key] = raw;
  }
  next[id] = nextValue;
  return next;
}

export function FillQuestion({ question, value, onChange, disabled = false }: FillQuestionProps) {
  const hasBlanks = Boolean(question.blanks?.length);

  if (hasBlanks) {
    return (
      <div className="q-fill">
        <p className="q-text q-fill-inline">
          {question.parts?.length
            ? question.parts.map((part, index) => {
                if (typeof part === "string") return <span key={`text-${index}`}>{part}</span>;
                return (
                  <input
                    key={part.blankId}
                    className="q-input q-blank-input"
                    type="text"
                    value={getBlankValue(value, part.blankId)}
                    onChange={(e) => onChange(setBlankValue(value, part.blankId, e.target.value))}
                    placeholder={part.placeholder ?? "空"}
                    disabled={disabled}
                    aria-label={`填空 ${part.blankId}`}
                  />
                );
              })
            : question.question}
        </p>
        {!question.parts?.length && (
          <div className="q-blank-list">
            {question.blanks?.map((blank, index) => (
              <label className="q-blank-field" key={blank.id}>
                <span>空 {index + 1}</span>
                <input
                  className="q-input q-blank-input"
                  type="text"
                  value={getBlankValue(value, blank.id)}
                  onChange={(e) => onChange(setBlankValue(value, blank.id, e.target.value))}
                  disabled={disabled}
                  aria-label={`填空 ${index + 1}`}
                />
              </label>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="q-fill">
      <p className="q-text">{question.question}</p>
      <input
        className="q-input"
        type="text"
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder="输入答案..."
        disabled={disabled}
        aria-label="填空答案"
      />
    </div>
  );
}
