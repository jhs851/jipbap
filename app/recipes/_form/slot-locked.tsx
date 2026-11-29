import type { Slot } from "@/domain/recipe";
import { SLOT_LABELS } from "../../(plan)/plan-format";
import { FIELD_LABEL } from "./control-class";

interface SlotLockedProps {
  slot: Slot;
}

/** 수정 폼의 슬롯: 바꿀 수 없어 지금 슬롯만 글자로 보인다 (docs/design.md 4.3, L2) */
export function SlotLocked({ slot }: SlotLockedProps) {
  return (
    <div>
      <p className={FIELD_LABEL}>슬롯</p>
      <p className="text-body">{SLOT_LABELS[slot]}</p>
      <p className="text-caption text-ink-muted">
        슬롯은 바꿀 수 없습니다. 다른 끼니에 쓰려면 새 레시피로 추가해 주세요.
      </p>
    </div>
  );
}
