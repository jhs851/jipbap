import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { controlClass, FIELD_LABEL } from "./control-class";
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
 * 선택 칸 (docs/design.md 1.6): 입력 칸과 같은 모양에 오른쪽 화살표(chevron-down 16). 네이티브 선택 요소다.
 * 화살표는 글자 아이콘과 같은 16px로 두고 칸 오른쪽 여백 16 안에 놓는다.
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
          className={`${controlClass(error !== undefined)} appearance-none pr-12 *:text-ink ${value === "" ? "text-ink-muted" : "text-ink"}`}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="-translate-y-1/2 pointer-events-none absolute top-1/2 right-4 size-4 text-ink-muted"
        />
      </div>
      {error !== undefined && <FieldError id={errorId} message={error} />}
    </div>
  );
}
