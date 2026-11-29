import type { InputHTMLAttributes } from "react";
import { controlClass, FIELD_LABEL } from "./control-class";
import { FieldError } from "./field-error";
import { errorIdOf } from "./recipe-errors";

interface TextFieldProps {
  id: string;
  /** 보이는 라벨. 없으면 ariaLabel로 이름을 붙인다 (기존 재료의 분량 칸) */
  label?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** 칸 안 오른쪽의 단위 (kcal, g 등) */
  unit?: string;
  placeholder?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  /** 칸 아래 도움말. 오류 문구가 있으면 그 아래에 둔다 */
  help?: string;
}

/** 라벨, 글자 입력 칸, 단위, 오류 문구, 도움말 (docs/design.md 1.6, 4.3, 4.4) */
export function TextField({
  id,
  label,
  ariaLabel,
  value,
  onChange,
  error,
  unit,
  placeholder,
  inputMode,
  maxLength,
  help,
}: TextFieldProps) {
  const errorId = errorIdOf(id);
  const helpId = `${id}-help`;
  const describedBy = [error && errorId, help && helpId]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      {label !== undefined && (
        <label htmlFor={id} className={FIELD_LABEL}>
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type="text"
          aria-label={ariaLabel}
          aria-invalid={error !== undefined || undefined}
          aria-describedby={describedBy || undefined}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          placeholder={placeholder}
          inputMode={inputMode}
          maxLength={maxLength}
          autoComplete="off"
          className={`${controlClass(error !== undefined)} text-ink tabular-nums ${unit === undefined ? "" : "pr-12"}`}
        />
        {unit !== undefined && (
          <span
            aria-hidden="true"
            className="-translate-y-1/2 pointer-events-none absolute top-1/2 right-4 text-caption text-ink-muted"
          >
            {unit}
          </span>
        )}
      </div>
      {error !== undefined && <FieldError id={errorId} message={error} />}
      {help !== undefined && (
        <p id={helpId} className="mt-1 text-caption text-ink-muted">
          {help}
        </p>
      )}
    </div>
  );
}
