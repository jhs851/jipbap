import { ChevronDown } from "lucide-react";
import { type Ref, useId } from "react";
import { WEEKDAYS, type Weekday } from "@/domain/settings";
import { fieldClass } from "../_components/field-class";
import { WEEKDAY_SHORT } from "../(plan)/plan-format";
import { FieldError } from "./field-error";

interface WeekdaySelectProps {
  value: Weekday;
  error: string | null;
  onValueChange: (value: Weekday) => void;
  ref?: Ref<HTMLSelectElement>;
}

function isWeekday(value: string): value is Weekday {
  return (WEEKDAYS as readonly string[]).includes(value);
}

/** 치팅밀 요일 선택 칸 (docs/design.md 5.1): 월요일 ~ 일요일. 네이티브 선택 요소에 오른쪽 화살표 (1.6) */
export function WeekdaySelect({
  value,
  error,
  onValueChange,
  ref,
}: WeekdaySelectProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-caption text-ink-muted">
        요일
      </label>
      <div className="relative">
        <select
          ref={ref}
          id={id}
          value={value}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          onChange={(event) => {
            const next = event.currentTarget.value;
            if (isWeekday(next)) onValueChange(next);
          }}
          className={`${fieldClass(error !== null)} appearance-none text-ink`}
        >
          {WEEKDAYS.map((weekday) => (
            <option key={weekday} value={weekday}>
              {WEEKDAY_SHORT[weekday]}요일
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 my-auto size-5 text-ink-muted"
        />
      </div>
      {error !== null && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
