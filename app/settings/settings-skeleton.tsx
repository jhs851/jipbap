const BLOCK = "motion-safe:animate-skeleton rounded-card bg-surface-muted";

/**
 * 설정을 불러오는 동안 (docs/design.md 5.4의 로딩). 제목은 바로 보이고(page.tsx),
 * 카드 3장 자리(높이 약 250, 190, 400)가 로딩 뼈대다.
 */
export function SettingsSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <div aria-hidden="true" className="flex flex-col gap-2">
        <div className={`h-62.5 ${BLOCK}`} />
        <div className={`h-47.5 ${BLOCK}`} />
        <div className={`h-100 ${BLOCK}`} />
      </div>
    </>
  );
}
