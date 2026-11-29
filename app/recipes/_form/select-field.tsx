import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { fieldClass } from "../../_components/field-class";
import { FIELD_LABEL } from "./control-class";
import { FieldError } from "./field-error";
import { errorIdOf } from "./recipe-errors";

interface SelectFieldProps {
  id: string;
  label?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** <option>들 */
  children: ReactNode;
}

/**
 * 선택 칸 (docs/design.md 1.6, 4.3): 입력 칸과 같은 모양에 오른쪽 화살표(chevron-down 20px, 오른쪽 끝에서 12). 네이티브 선택 요소다.
 * 처음 값은 모두 value ""다 (주 단백질·카테고리·단위의 `고르기`, 재료의 `재료 고르기`).
 */
export function SelectField({
  id,
  label,
  ariaLabel,
  value,
  onChange,
  error,
  children,
}: SelectFieldProps) {
  const errorId = errorIdOf(id);

  return (
    <div>
      {label !== undefined && (
        <label htmlFor={id} className={FIELD_LABEL}>
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={id}
          aria-label={ariaLabel}
          aria-invalid={error !== undefined || undefined}
          aria-describedby={error === undefined ? undefined : errorId}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          // 처음 값(value "": `고르기`, `재료 고르기`)이면 ink-muted다 (1.3). 펼친 목록의 항목은 ink로 둔다
          className={`${fieldClass(error !== undefined)} appearance-none *:text-ink ${value === "" ? "text-ink-muted" : "text-ink"}`}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 my-auto size-5 text-ink-muted"
        />
      </div>
      {error !== undefined && <FieldError id={errorId} message={error} />}
    </div>
  );
}
