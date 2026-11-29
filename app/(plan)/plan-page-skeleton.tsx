import { WEEKDAYS } from "@/domain/settings";
import { WEEKDAY_SHORT } from "./plan-format";

const BLOCK = "motion-safe:animate-skeleton bg-surface-muted";

/**
 * 오늘이 정해지기 전(주소를 읽기 전)의 아주 짧은 순간에 보이는 뼈대. 미리 만들어 두는 화면(정적 셸)에 들어간다.
 * 날짜를 아직 모르므로 요일 글자만 보인다. 그 밖의 자리는 2.7의 로딩 뼈대와 같다.
 */
export function PlanPageSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-1 flex-col pt-2">
      <div className="h-11" />
      <div className="h-5" />
      <ul className="mt-2 grid grid-cols-7 gap-1 px-3">
        {WEEKDAYS.map((weekday) => (
          <li
            key={weekday}
            className="flex h-17 flex-col items-center justify-center gap-1 rounded-control border border-line bg-surface text-micro"
          >
            {WEEKDAY_SHORT[weekday]}
            <span className={`block h-4 w-6 ${BLOCK}`} />
          </li>
        ))}
      </ul>
      <div className="mt-3 px-4">
        <div className={`h-12 rounded-control ${BLOCK}`} />
        <div className="mt-2 flex flex-col gap-2">
          <div
            className={`box-content h-31 rounded-card border border-transparent ${BLOCK}`}
          />
          <div
            className={`box-content h-31 rounded-card border border-transparent ${BLOCK}`}
          />
          <div
            className={`box-content h-31 rounded-card border border-transparent ${BLOCK}`}
          />
        </div>
      </div>
    </div>
  );
}
