const BLOCK = "motion-safe:animate-skeleton bg-surface-muted";

/**
 * 장보기 목록을 불러오는 동안 (docs/design.md 3.6의 로딩). 제목은 바로 보이고(page.tsx),
 * 주 줄·개수 줄 자리(20 × 2)와 카드 3장 자리(112 × 3)가 로딩 뼈대다.
 */
export function ShoppingSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <div aria-hidden="true">
        <div className={`h-5 rounded-control ${BLOCK}`} />
        <div className={`mt-1 h-5 rounded-control ${BLOCK}`} />
        <div className="mt-6 flex flex-col gap-2">
          <div className={`h-28 rounded-card ${BLOCK}`} />
          <div className={`h-28 rounded-card ${BLOCK}`} />
          <div className={`h-28 rounded-card ${BLOCK}`} />
        </div>
      </div>
    </>
  );
}
