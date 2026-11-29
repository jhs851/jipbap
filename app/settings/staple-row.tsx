import { Lock } from "lucide-react";
import type { StapleItem } from "@/domain/staple-settings";
import { SECONDARY_BUTTON } from "../_components/button-class";
import { AlertLine } from "../(plan)/alert-line";
import type { PlanNotice } from "../(plan)/plan-notice";
import { SteadyBusyLabel } from "./steady-busy-label";

interface StapleRowProps {
  item: StapleItem;
  /** 이 품목을 해제하는 중 */
  isReleasing: boolean;
  /** 상시 재고 저장이 하나 진행 중이라 해제를 누를 수 없음 */
  locked: boolean;
  /** 해제가 거절되거나 실패했을 때 줄 아래에 보일 문구. 없으면 null */
  notice: PlanNotice | null;
  onRelease: () => void;
}

/**
 * 상시 재고 품목 줄 (docs/design.md 5.5): 높이 48, 왼쪽에 이름(body), 오른쪽 끝에 둘 중 하나.
 * - 해제할 수 없는 품목: lock 16px + "해제 불가" (caption ink-muted). 버튼이 아니다.
 * - 해제할 수 있는 품목: 보조 버튼 "해제" (보이는 높이 36, 누르는 영역 44). 스크린리더 이름 "{이름} 상시 재고 해제".
 * 해제가 실패하면 줄 아래에 1.9의 문구가 나오고 품목은 그대로 남는다.
 */
export function StapleRow({
  item,
  isReleasing,
  locked,
  notice,
  onRelease,
}: StapleRowProps) {
  return (
    <li>
      <div className="flex min-h-12 items-center justify-between gap-2">
        <span className="min-w-0 text-body">{item.name}</span>
        {item.removable ? (
          <button
            type="button"
            aria-label={`${item.name} 상시 재고 해제`}
            className={`${SECONDARY_BUTTON} hit-area-44 relative h-9 shrink-0 px-3`}
            disabled={locked}
            aria-busy={isReleasing}
            onClick={onRelease}
          >
            <SteadyBusyLabel
              busy={isReleasing}
              idle="해제"
              busyText="해제 중…"
            />
          </button>
        ) : (
          <span className="flex shrink-0 items-center gap-2 text-caption text-ink-muted">
            <Lock aria-hidden="true" className="size-4" />
            해제 불가
          </span>
        )}
      </div>
      {notice !== null && (
        <div className="pb-3">
          <AlertLine tone={notice.tone}>{notice.text}</AlertLine>
        </div>
      )}
    </li>
  );
}
