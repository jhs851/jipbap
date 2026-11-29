import {
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from "../../_components/button-class";
import { AlertLine } from "../../(plan)/alert-line";
import { BusyLabel } from "../../(plan)/busy-label";

interface RecipeFormBottomBarProps {
  isSaving: boolean;
  /** 이 폼의 다른 저장(비활성화)이 진행 중이라 누를 수 없음 */
  disabled: boolean;
  /** 저장 버튼 바로 위 알림 줄의 실패 문구 (4.4, 4.5). 없으면 null */
  failure: string | null;
  onCancel: () => void;
  onSave: () => void;
}

/**
 * 폼 아래 고정 버튼 줄 (docs/design.md 4.3의 4번, 2.5와 같은 모양): 알림 줄 자리 → 취소(3분의 1) / 저장(3분의 2).
 * 하단 탭 바로 위에 머문다. 저장 중에는 저장 글자가 "저장 중…"이고 두 버튼 모두 누를 수 없다 (4.5).
 */
export function RecipeFormBottomBar({
  isSaving,
  disabled,
  failure,
  onCancel,
  onSave,
}: RecipeFormBottomBarProps) {
  const isLocked = isSaving || disabled;

  return (
    <div className="sticky bottom-above-tabs mt-auto bg-canvas">
      {failure !== null && (
        <div className="px-4 py-2">
          <AlertLine tone="failure">{failure}</AlertLine>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2 border-line border-t px-4 py-2">
        <button
          type="button"
          className={`${SECONDARY_BUTTON} h-12`}
          disabled={isLocked}
          onClick={onCancel}
        >
          취소
        </button>
        <button
          type="button"
          className={`${PRIMARY_BUTTON} col-span-2`}
          disabled={isLocked}
          aria-busy={isSaving}
          onClick={onSave}
        >
          {isSaving ? <BusyLabel>저장 중…</BusyLabel> : "저장"}
        </button>
      </div>
    </div>
  );
}
