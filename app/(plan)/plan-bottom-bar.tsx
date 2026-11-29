import { Check, Lock } from "lucide-react";
import Link from "next/link";
import type { PlanStatus } from "@/domain/plan";
import type { WeekPeriod } from "@/domain/week-period";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../_components/button-class";
import { AlertLine } from "./alert-line";
import { BusyLabel } from "./busy-label";
import type { PlanNotice } from "./plan-notice";

export type PlanAction = "regenerate" | "confirm";

interface PlanBottomBarProps {
  period: WeekPeriod;
  /** 그 주의 식단 상태. 식단이 없으면 null */
  status: PlanStatus | null;
  busyAction: PlanAction | null;
  /** 이 화면의 다른 저장(끼니 카드, 교체)이 진행 중이라 누를 수 없음 */
  disabled: boolean;
  notice: PlanNotice | null;
  onDismissNotice: () => void;
  onAction: (action: PlanAction) => void;
  /** "장보기 보기"가 여는 주소. 이 주의 장보기다 (N4) */
  shoppingHref: string;
}

/**
 * 아래 고정 영역 (docs/design.md 2.5): 알림 줄 자리 → 버튼 줄. 하단 탭 바로 위에 머문다.
 * 처리 중에는 버튼 글자가 바뀌고 같은 줄의 버튼을 모두 누를 수 없다 (1.6).
 * 초안이 있는 주의 "새로 짜기"는 확인 창을 거친다 (그 판단은 부르는 쪽이 한다).
 */
export function PlanBottomBar({
  period,
  status,
  busyAction,
  disabled,
  notice,
  onDismissNotice,
  onAction,
  shoppingHref,
}: PlanBottomBarProps) {
  const isBusy = busyAction !== null || disabled;

  return (
    <div className="sticky bottom-above-tabs mt-auto bg-canvas">
      {notice !== null && (
        <div className="px-4 py-2">
          <AlertLine tone={notice.tone} onDismiss={onDismissNotice}>
            {notice.text}
          </AlertLine>
        </div>
      )}
      <div className="border-line border-t px-4 py-2">
        {period === "past" && (
          <p className="flex h-12 items-center gap-1 text-caption text-ink-muted">
            <Lock aria-hidden="true" className="size-3.5 shrink-0" />
            지난 주는 보기 전용입니다. 메뉴를 바꿀 수 없습니다.
          </p>
        )}
        {period !== "past" && status === null && (
          <button
            type="button"
            className={`${PRIMARY_BUTTON} w-full`}
            disabled={isBusy}
            aria-busy={busyAction === "regenerate"}
            onClick={() => onAction("regenerate")}
          >
            {busyAction === "regenerate" ? (
              <BusyLabel>짜는 중…</BusyLabel>
            ) : (
              "새로 짜기"
            )}
          </button>
        )}
        {period !== "past" && status === "draft" && (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              className={`${SECONDARY_BUTTON} h-12`}
              disabled={isBusy}
              aria-busy={busyAction === "regenerate"}
              onClick={() => onAction("regenerate")}
            >
              {busyAction === "regenerate" ? (
                <BusyLabel>짜는 중…</BusyLabel>
              ) : (
                "새로 짜기"
              )}
            </button>
            <button
              type="button"
              className={`${PRIMARY_BUTTON} col-span-2`}
              disabled={isBusy}
              aria-busy={busyAction === "confirm"}
              onClick={() => onAction("confirm")}
            >
              {busyAction === "confirm" ? (
                <BusyLabel>확정하는 중…</BusyLabel>
              ) : (
                "확정"
              )}
            </button>
          </div>
        )}
        {period !== "past" && status === "confirmed" && (
          <div className="grid grid-cols-2 items-center gap-2">
            <div>
              <p className="flex items-center gap-1 font-bold text-label text-ok">
                <Check aria-hidden="true" className="size-3.5" />
                확정됨
              </p>
              <p className="text-ink-muted text-micro">
                새로 짜기는 할 수 없습니다
              </p>
            </div>
            <Link href={shoppingHref} className={PRIMARY_BUTTON}>
              장보기 보기
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
