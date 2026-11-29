import { type Ref, useId } from "react";
import { fieldClass } from "../_components/field-class";
import { FieldError } from "./field-error";

interface NumberFieldProps {
  label: string;
  /** 칸 안 오른쪽에 보이는 단위 (kcal, g) */
  unit: string;
  value: string;
  /** 항목 아래 오류 문구. 없으면 null */
  error: string | null;
  onValueChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
}

/**
 * 숫자 입력 칸 (docs/design.md 1.6, 5.1). 라벨은 칸 위에 caption ink-muted, 라벨과 칸 사이 4.
 *
 * type="number"가 아니라 글자 칸에 숫자 키패드(inputMode)를 띄운다. "1800.5"나 "abc"를 입력한 그대로
 * 서버에 보내야 5.3의 "숫자만 입력해 주세요"를 보일 수 있다 (type="number"는 브라우저가 값을 비워 버린다).
 */
export function NumberField({
  label,
  unit,
  value,
  error,
  onValueChange,
  ref,
}: NumberFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-caption text-ink-muted">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          onChange={(event) => onValueChange(event.currentTarget.value)}
          className={`${fieldClass(error !== null)} text-ink`}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-caption text-ink-muted"
        >
          {unit}
        </span>
      </div>
      {error !== null && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
