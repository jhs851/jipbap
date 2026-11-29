import { Check } from "lucide-react";
import { SLOTS, type Slot } from "@/domain/recipe";
import { SLOT_LABELS } from "../../(plan)/plan-format";
import { FIELD_LABEL } from "./control-class";
import { FieldError } from "./field-error";
import { errorIdOf, FIELD_IDS } from "./recipe-errors";

interface SlotChoiceProps {
  value: Slot | "";
  onChange: (slot: Slot) => void;
  error?: string;
}

/**
 * 추가 폼의 슬롯 고르기 칸 3개: 점심 / 저녁 / 간식 (docs/design.md 1.6, 4.3). 네이티브 라디오 버튼이다.
 * 처음에는 아무것도 골라져 있지 않다. 고른 칸: 바탕 accent, 글자 on-accent 굵기 700, 앞에 ✓ (check 14, 사이 4).
 * 포커스 테두리는 라디오를 감싼 칸에 그린다 (1.7, 바깥).
 */
export function SlotChoice({ value, onChange, error }: SlotChoiceProps) {
  const errorId = errorIdOf(FIELD_IDS.slot);

  return (
    <fieldset
      aria-describedby={error === undefined ? undefined : errorId}
      aria-invalid={error !== undefined || undefined}
    >
      <legend className={FIELD_LABEL}>슬롯</legend>
      <div className="grid grid-cols-3 gap-2">
        {SLOTS.map((slot, index) => (
          <label
            key={slot}
            className="pressable flex h-12 cursor-pointer items-center justify-center gap-1 rounded-control bg-surface-muted text-ink text-label outline-accent outline-offset-2 has-checked:bg-accent has-checked:font-bold has-checked:text-on-accent has-focus-visible:outline-2"
          >
            <input
              // 맨 앞 칸이 포커스를 받는 자리다 (4.4: 맨 위 오류 항목으로 포커스)
              id={index === 0 ? FIELD_IDS.slot : undefined}
              type="radio"
              name="slot"
              value={slot}
              checked={value === slot}
              onChange={() => onChange(slot)}
              className="peer sr-only"
            />
            <Check
              aria-hidden="true"
              className="hidden size-3.5 peer-checked:block"
            />
            {SLOT_LABELS[slot]}
          </label>
        ))}
      </div>
      {error !== undefined && <FieldError id={errorId} message={error} />}
    </fieldset>
  );
}
