import { Check, CircleAlert, Info, X } from "lucide-react";
import type { ReactNode } from "react";

type AlertTone = "failure" | "warning" | "done";

interface AlertLineProps {
  tone: AlertTone;
  children: ReactNode;
  /** 있으면 오른쪽에 닫기 버튼(44 × 44)이 붙는다 */
  onDismiss?: () => void;
}

const TONE_STYLE: Record<AlertTone, { Icon: typeof Info; color: string }> = {
  failure: { Icon: CircleAlert, color: "text-danger" },
  warning: { Icon: Info, color: "text-warn" },
  done: { Icon: Check, color: "text-ok" },
};

/**
 * 알림 줄 (docs/design.md 1.9): 아이콘 16px + caption. 종류는 아이콘 모양과 문구로 구분되고 색은 거든다.
 * 실패는 나오는 즉시 스크린리더가 읽고(alert), 알림과 완료는 하던 말을 끊지 않고 읽는다(status).
 */
export function AlertLine({ tone, children, onDismiss }: AlertLineProps) {
  const { Icon, color } = TONE_STYLE[tone];

  return (
    <div className="flex items-center gap-2">
      <p
        role={tone === "failure" ? "alert" : "status"}
        className={`flex flex-1 items-start gap-2 text-caption ${color}`}
      >
        {/* 아이콘을 첫 줄 글자 높이(20)의 가운데에 둔다 */}
        <span className="flex h-5 shrink-0 items-center">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span>{children}</span>
      </p>
      {onDismiss !== undefined && (
        <button
          type="button"
          aria-label="알림 닫기"
          className="pressable flex size-11 shrink-0 items-center justify-center text-ink-muted"
          onClick={onDismiss}
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
  );
}
