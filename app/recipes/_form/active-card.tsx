import { SECONDARY_BUTTON } from "../../_components/button-class";
import { AlertLine } from "../../(plan)/alert-line";
import { BusyLabel } from "../../(plan)/busy-label";

interface ActiveCardProps {
  isActive: boolean;
  isBusy: boolean;
  /** 이 폼의 다른 저장이 진행 중이라 누를 수 없음 */
  disabled: boolean;
  /** 비활성화·다시 활성화가 실패했을 때 버튼 아래 문구 (4.5). 없으면 null */
  failure: string | null;
  onToggle: () => void;
}

/**
 * 수정 폼의 "식단에 쓰기" 카드 (docs/design.md 4.5). 버튼을 누르면 확인 없이 바로 저장한다.
 * 이 버튼은 폼의 다른 입력을 저장하지 않으므로 그 도움말을 설명 아래에 둔다.
 */
export function ActiveCard({
  isActive,
  isBusy,
  disabled,
  failure,
  onToggle,
}: ActiveCardProps) {
  return (
    <section className="mt-6 rounded-card border border-line bg-surface px-4 py-3">
      <h2 className="text-heading">식단에 쓰기</h2>
      <p className="mt-2 text-caption text-ink-muted">
        {isActive
          ? "지금은 활성입니다. 비활성화하면 새로 짜기와 교체 후보에 나오지 않습니다. 이미 저장된 식단에는 그대로 남습니다."
          : "지금은 비활성입니다. 새로 짜기와 교체 후보에 나오지 않습니다. 다시 활성화하면 다시 나옵니다."}
      </p>
      <p className="mt-1 text-ink-muted text-micro">
        위에서 고친 내용은 저장을 눌러야 반영됩니다.
      </p>
      <button
        type="button"
        className={`${SECONDARY_BUTTON} mt-3 h-11 w-full`}
        disabled={isBusy || disabled}
        aria-busy={isBusy}
        onClick={onToggle}
      >
        {isBusy ? (
          <BusyLabel>바꾸는 중…</BusyLabel>
        ) : isActive ? (
          "비활성화"
        ) : (
          "다시 활성화"
        )}
      </button>
      {failure !== null && (
        <div className="mt-2">
          <AlertLine tone="failure">{failure}</AlertLine>
        </div>
      )}
    </section>
  );
}
