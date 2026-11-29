import { Check } from "lucide-react";
import { type Ref, useId } from "react";
import { CHEAT_SLOTS, type CheatSlot } from "@/domain/settings";
import { SLOT_LABELS } from "../(plan)/plan-format";
import { FieldError } from "./field-error";

interface CheatSlotChoiceProps {
  value: CheatSlot;
  error: string | null;
  onValueChange: (value: CheatSlot) => void;
  /** 오류가 났을 때 포커스를 줄 자리 (고른 칸의 라디오) */
  ref?: Ref<HTMLInputElement>;
}

/**
 * 치팅밀 끼니 고르기 칸 (docs/design.md 1.6, 5.1): 점심 / 저녁 두 칸. 간식은 없다 (Q11).
 * 네이티브 라디오 버튼으로 만들고(화살표 키로 고른다) 라디오는 숨긴 채 칸 전체를 라벨로 그린다.
 * 고른 칸: 바탕 accent, 글자 on-accent 굵기 700, 앞에 check. 나머지: 바탕 surface-muted, 글자 ink. 높이 48, 칸 사이 8.
 */
export function CheatSlotChoice({
  value,
  error,
  onValueChange,
  ref,
}: CheatSlotChoiceProps) {
  const name = useId();
  const errorId = `${name}-error`;

  return (
    <fieldset
      className="flex flex-col gap-1"
      aria-describedby={error === null ? undefined : errorId}
    >
      <legend className="mb-1 text-caption text-ink-muted">끼니</legend>
      <div className="grid grid-cols-2 gap-2">
        {CHEAT_SLOTS.map((slot) => {
          const checked = value === slot;

          return (
            <label
              key={slot}
              className={`pressable flex h-12 cursor-pointer items-center justify-center gap-1 rounded-control text-body has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-offset-2 ${
                checked
                  ? "bg-accent font-bold text-on-accent"
                  : "bg-surface-muted text-ink"
              }`}
            >
              <input
                ref={checked ? ref : undefined}
                type="radio"
                name={name}
                value={slot}
                checked={checked}
                onChange={() => onValueChange(slot)}
                className="sr-only"
              />
              {checked && <Check aria-hidden="true" className="size-3.5" />}
              {SLOT_LABELS[slot]}
            </label>
          );
        })}
      </div>
      {error !== null && <FieldError id={errorId}>{error}</FieldError>}
    </fieldset>
  );
}
