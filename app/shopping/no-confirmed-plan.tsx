import Link from "next/link";
import { PRIMARY_BUTTON } from "../_components/button-class";

interface NoConfirmedPlanProps {
  isPast: boolean;
  /** 같은 주의 식단 화면 주소 */
  planHref: string;
}

/** 확정된 식단이 없는 주 (docs/design.md 3.6, 3.7). 가운데 정렬, 위아래 여백 32 */
export function NoConfirmedPlan({ isPast, planHref }: NoConfirmedPlanProps) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center">
      <h2 className="text-title">이 주에는 확정한 식단이 없습니다</h2>
      <p className="text-body text-ink-muted">
        {isPast
          ? "지난 주라 식단을 새로 짜거나 확정할 수 없습니다."
          : "식단을 짜고 확정하면 장보기 목록이 만들어집니다."}
      </p>
      <Link href={planHref} className={`${PRIMARY_BUTTON} mt-4 w-full`}>
        식단 화면으로 가기
      </Link>
    </div>
  );
}
